import { Calendar } from '../models/Calendar.js';
import { Event } from '../models/Event.js';
import { DEFAULT_ARRANGEMENT_MINUTES, EVENT_CATEGORIES, HEX_COLOR_REGEX } from '../config/constants.js';
import { badRequest, notFound } from '../utils/errors.js';
import { assertObjectId, pickFields } from '../utils/validate.js';
import { daysBetween, endOfUtcDay, parseDateTime, parseDay } from '../utils/dates.js';
import { assertCanWriteEvents, getCalendarForUser, getEventForUser, hasRole } from './access.js';
import { currentAndNextYear, ensureHolidays, yearsBetween } from './holidayService.js';

// Everything the client may send when creating or editing an event.
// invitees are handled separately (stage 5); creator is always the current user.
const EVENT_FIELDS = [
  'calendar', 'category', 'name', 'description', 'start', 'end', 'allDay', 'location', 'done', 'color',
];
const DATE_FIELDS = ['start', 'end', 'allDay', 'category'];

const MAX_RANGE_DAYS = 400; // a year view plus margin
const MAX_RANGE_RESULTS = 2000; // protects the server from huge responses
const MAX_SEARCH_RESULTS = 50;
const MAX_QUERY_LENGTH = 100;

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

function defaultEnd(category, allDay, start) {
  if (allDay) return endOfUtcDay(start); // one day
  if (category === 'arrangement') return new Date(start.getTime() + DEFAULT_ARRANGEMENT_MINUTES * 60_000);
  return start; // reminder / task: a point in time
}

/**
 * Computes the final { start, end, allDay } of an event.
 *
 * input: raw values from the request (undefined = not sent)
 * prev:  the event before the change (null when creating)
 *
 * Rules:
 * - timed events: ISO datetime with a zone; all-day events: "YYYY-MM-DD".
 * - no end: default (arrangement +60 min, reminder/task = start, all-day = same day).
 * - editing: moving start without end keeps the duration.
 * - reminder always ends when it starts (or at the end of its day).
 */
export function resolveDates({ category, input, prev = null }) {
  const details = {};
  const allDay = input.allDay ?? prev?.allDay ?? false;

  if (typeof allDay !== 'boolean') {
    throw badRequest('Validation failed', { allDay: 'allDay must be true or false' });
  }

  const parse = allDay ? parseDay : parseDateTime;
  const formatHint = allDay
    ? 'must be a date like 2026-12-05 (allDay event)'
    : 'must be an ISO date with a time zone, like 2026-12-05T10:00:00+02:00';
  const allDayChanged = prev !== null && prev.allDay !== allDay;

  let start;
  if (input.start !== undefined) {
    start = parse(input.start);
    if (!start) details.start = `start ${formatHint}`;
  } else if (prev && !allDayChanged) {
    start = prev.start;
  } else {
    details.start = prev ? 'Send start when changing allDay' : 'Start date is required';
  }

  let end = null;
  if (input.end !== undefined && input.end !== null) {
    end = parse(input.end);
    if (!end) details.end = `end ${formatHint}`;
    else if (allDay) end = endOfUtcDay(end); // the last day is inclusive
  }

  if (Object.keys(details).length > 0) throw badRequest('Validation failed', details);

  if (!end && input.end !== null) {
    const sameShape = prev && !allDayChanged && prev.category === category;
    if (sameShape && input.start !== undefined) {
      end = new Date(start.getTime() + (prev.end - prev.start)); // moved: keep duration
    } else if (sameShape) {
      end = prev.end; // start not touched
    }
  }
  if (!end) end = defaultEnd(category, allDay, start);

  if (category === 'reminder') end = allDay ? endOfUtcDay(start) : start;

  if (end < start) {
    throw badRequest('Validation failed', { end: 'End date cannot be before start date' });
  }

  return { start, end, allDay };
}

// ---------------------------------------------------------------------------
// Response shape
// ---------------------------------------------------------------------------

/**
 * Adds what the frontend needs to draw an event:
 * - color: the color to draw with. First match wins:
 *   the event's own color -> the creator's eventColor in this calendar -> the calendar color;
 * - customColor: the event's own color or null (for the edit form);
 * - canEdit: may the current user change / delete it;
 * - canMarkDone: may the current user toggle "done" (tasks, any member).
 * Expects creator to be populated with name.
 */
function toView(event, calendar, role) {
  const json = event.toJSON();
  const creatorId = event.creator?._id ?? event.creator;
  const creatorMember = creatorId ? calendar.getMember(creatorId) : null;
  const writable = !calendar.isHolidays;

  return {
    ...json,
    // Holidays are technically "created" by the calendar owner; the UI should not say so.
    creator: event.creator && !calendar.isHolidays ? { _id: event.creator._id, name: event.creator.name } : null,
    color: event.color ?? creatorMember?.eventColor ?? calendar.color,
    customColor: event.color ?? null,
    canEdit: writable && hasRole(role, 'editor'),
    canMarkDone: writable && event.category === 'task',
  };
}

async function viewOne(event, calendar, role) {
  await event.populate('creator', 'name');
  return toView(event, calendar, role);
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

// "a,b" or ["a", "b"] (repeated query param) -> ["a", "b"]
function parseList(value) {
  if (value === undefined) return null;
  const raw = Array.isArray(value) ? value.join(',') : String(value);
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

/**
 * Which calendars a query looks at.
 * - ?calendars=id1,id2 -> exactly those (404 if any is not mine);
 * - nothing           -> all my calendars except the ones I hid.
 * Returns a Map id -> { calendar, role }.
 */
async function resolveCalendars(userId, calendarsParam) {
  const ids = parseList(calendarsParam);
  const result = new Map();

  if (ids) {
    if (ids.length === 0) throw badRequest('Validation failed', { calendars: 'List at least one calendar id' });
    ids.forEach((id) => assertObjectId(id, 'calendars'));

    const unique = [...new Set(ids)];
    const found = await Calendar.find({ _id: { $in: unique }, 'members.user': userId });
    if (found.length !== unique.length) throw notFound('Calendar not found');

    for (const c of found) result.set(String(c._id), { calendar: c, role: c.roleOf(userId) });
    return result;
  }

  const all = await Calendar.find({ 'members.user': userId });
  for (const c of all) {
    if (!c.getMember(userId).hidden) result.set(String(c._id), { calendar: c, role: c.roleOf(userId) });
  }
  return result;
}

const calendarDocs = (calendars) => [...calendars.values()].map((v) => v.calendar);

function parseCategories(value) {
  const list = parseList(value);
  if (!list) return null;
  const invalid = list.filter((c) => !EVENT_CATEGORIES.includes(c));
  if (list.length === 0 || invalid.length > 0) {
    throw badRequest('Validation failed', {
      categories: `Categories must be from: ${EVENT_CATEGORIES.join(', ')}`,
    });
  }
  return list;
}

async function findAndShape(filter, calendars, { sort, limit }) {
  const events = await Event.find(filter).sort(sort).limit(limit).populate('creator', 'name');
  return events.map((e) => {
    const { calendar, role } = calendars.get(String(e.calendar));
    return toView(e, calendar, role);
  });
}

/**
 * Events that overlap [from, to): they start before `to` and end at or after `from`.
 * So an event that began last month and ends this month is included.
 */
export async function listEvents(userId, query) {
  const details = {};
  const from = parseDateTime(query.from);
  const to = parseDateTime(query.to);
  const dateHint = 'must be an ISO date with a time zone, like 2026-12-01T00:00:00+02:00';

  if (!from) details.from = `from ${dateHint}`;
  if (!to) details.to = `to ${dateHint}`;
  if (from && to && to <= from) details.to = 'to must be after from';
  if (from && to && daysBetween(from, to) > MAX_RANGE_DAYS) {
    details.to = `The range must be at most ${MAX_RANGE_DAYS} days`;
  }
  if (Object.keys(details).length > 0) throw badRequest('Validation failed', details);

  const categories = parseCategories(query.categories);
  const calendars = await resolveCalendars(userId, query.calendars);
  await ensureHolidays(calendarDocs(calendars), yearsBetween(from, to));

  const filter = {
    calendar: { $in: [...calendars.keys()] },
    start: { $lt: to },
    end: { $gte: from },
  };
  if (categories) filter.category = { $in: categories };

  return findAndShape(filter, calendars, { sort: { start: 1 }, limit: MAX_RANGE_RESULTS });
}

// Escapes regex special characters, so "c++" or "(x)" are searched literally.
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Substring search in name and description, case-insensitive.
export async function searchEvents(userId, query) {
  const q = typeof query.q === 'string' ? query.q.trim() : '';
  if (!q) throw badRequest('Validation failed', { q: 'Search text is required' });
  if (q.length > MAX_QUERY_LENGTH) {
    throw badRequest('Validation failed', { q: `Search text must be at most ${MAX_QUERY_LENGTH} characters` });
  }

  const categories = parseCategories(query.categories);
  const calendars = await resolveCalendars(userId, query.calendars);
  // Search has no date range: make sure at least this and next year's holidays exist.
  await ensureHolidays(calendarDocs(calendars), currentAndNextYear());
  const pattern = new RegExp(escapeRegex(q), 'i');

  const filter = {
    calendar: { $in: [...calendars.keys()] },
    $or: [{ name: pattern }, { description: pattern }],
  };
  if (categories) filter.category = { $in: categories };

  return findAndShape(filter, calendars, { sort: { start: 1 }, limit: MAX_SEARCH_RESULTS });
}

export async function getEvent(eventId, userId) {
  const { event, calendar, role } = await getEventForUser(eventId, userId);
  return viewOne(event, calendar, role);
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

// Checks values Mongoose would otherwise silently cast ("yes" -> error, 1 -> true)
// or reject without a readable message ({} as a color).
function validateValueTypes(fields) {
  const details = {};
  if ('done' in fields && typeof fields.done !== 'boolean') {
    details.done = 'done must be true or false';
  }
  // null removes the event's own color.
  if ('color' in fields && fields.color !== null
    && !(typeof fields.color === 'string' && HEX_COLOR_REGEX.test(fields.color))) {
    details.color = 'Color must be a hex value like #3b82f6, or null';
  }
  if (Object.keys(details).length > 0) throw badRequest('Validation failed', details);
}

export async function createEvent(userId, body) {
  const fields = pickFields(body, EVENT_FIELDS);

  if (fields.calendar === undefined) {
    throw badRequest('Validation failed', { calendar: 'Calendar is required' });
  }
  const { calendar, role } = await getCalendarForUser(fields.calendar, userId);
  assertCanWriteEvents(calendar, role);
  validateValueTypes(fields);

  const dates = resolveDates({ category: fields.category, input: fields });

  const event = await Event.create({ ...fields, ...dates, creator: userId });
  return viewOne(event, calendar, role);
}

/**
 * - viewer: may only toggle `done` on a task;
 * - editor / owner: any field, any event of the calendar;
 * - moving to another calendar: editor+ in both calendars.
 */
export async function updateEvent(eventId, userId, body) {
  const { event, calendar, role } = await getEventForUser(eventId, userId);

  const fields = pickFields(body, EVENT_FIELDS);
  const keys = Object.keys(fields);
  if (keys.length === 0) {
    throw badRequest(`Nothing to update: send any of ${EVENT_FIELDS.join(', ')}`);
  }

  validateValueTypes(fields);

  const onlyDone = keys.length === 1 && keys[0] === 'done';
  if (onlyDone && !calendar.isHolidays) {
    if (event.category !== 'task') {
      throw badRequest('Validation failed', { done: 'Only tasks can be marked as done' });
    }
    // Any member, including viewer, may mark a task as done.
  } else {
    assertCanWriteEvents(calendar, role);
  }

  let targetCalendar = calendar;
  let targetRole = role;
  if (fields.calendar !== undefined && String(fields.calendar) !== String(event.calendar)) {
    ({ calendar: targetCalendar, role: targetRole } = await getCalendarForUser(fields.calendar, userId));
    assertCanWriteEvents(targetCalendar, targetRole);
  }

  const category = fields.category ?? event.category;
  if (DATE_FIELDS.some((k) => k in fields)) {
    const prev = {
      start: event.start, end: event.end, allDay: event.allDay, category: event.category,
    };
    Object.assign(fields, resolveDates({ category, input: fields, prev }));
  }

  event.set(fields);
  await event.save();
  return viewOne(event, targetCalendar, targetRole);
}

export async function deleteEvent(eventId, userId) {
  const { event, calendar, role } = await getEventForUser(eventId, userId);
  assertCanWriteEvents(calendar, role);
  await event.deleteOne();
}

import { Calendar } from '../models/Calendar.js';
import { Event } from '../models/Event.js';
import { User } from '../models/User.js';
import {
  DEFAULT_ARRANGEMENT_MINUTES, EMAIL_REGEX, EVENT_CATEGORIES, HEX_COLOR_REGEX, REMINDER_MINUTES,
} from '../config/constants.js';
import {
  badRequest, conflict, forbidden, notFound,
} from '../utils/errors.js';
import { assertObjectId, pickFields } from '../utils/validate.js';
import {
  daysBetween, endOfUtcDay, parseDateTime, parseDay,
} from '../utils/dates.js';
import {
  INVITEE, assertCanWriteEvents, getCalendarForUser, getEventForUser, hasRole, isInvitedUser,
} from './access.js';
import { invitationEmail } from './emails.js';
import { sendMail } from './mailer.js';
import { currentAndNextYear, ensureHolidays, yearsBetween } from './holidayService.js';
import { deleteEventNotes, moveEventNotes } from './noteService.js';

const EVENT_FIELDS = [
  'calendar', 'category', 'name', 'description', 'start', 'end', 'allDay', 'location', 'done', 'color',
  'reminderMinutes',
];
const DATE_FIELDS = ['start', 'end', 'allDay', 'category'];

const MAX_RANGE_DAYS = 400;
const MAX_RANGE_RESULTS = 2000;
const MAX_SEARCH_RESULTS = 50;
const MAX_QUERY_LENGTH = 100;

function defaultEnd(category, allDay, start) {
  if (allDay) return endOfUtcDay(start);
  if (category === 'arrangement') return new Date(start.getTime() + DEFAULT_ARRANGEMENT_MINUTES * 60_000);
  return start;
}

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
    else if (allDay) end = endOfUtcDay(end);
  }

  if (Object.keys(details).length > 0) throw badRequest('Validation failed', details);

  if (!end && input.end !== null) {
    const sameShape = prev && !allDayChanged && prev.category === category;
    if (sameShape && input.start !== undefined) {
      end = new Date(start.getTime() + (prev.end - prev.start));
    } else if (sameShape) {
      end = prev.end;
    }
  }
  if (!end) end = defaultEnd(category, allDay, start);

  if (category === 'reminder') end = allDay ? endOfUtcDay(start) : start;

  if (end < start) {
    throw badRequest('Validation failed', { end: 'End date cannot be before start date' });
  }

  return { start, end, allDay };
}

function toView(event, calendar, role, userId) {
  const json = event.toJSON();
  const creatorId = event.creator?._id ?? event.creator;
  const creatorMember = creatorId ? calendar.getMember(creatorId) : null;
  const writable = !calendar.isHolidays;
  const invitation = event.invitees.find((i) => i.user && String(i.user) === String(userId));

  return {
    ...json,
    creator: event.creator && !calendar.isHolidays
      ? { _id: event.creator._id, name: event.creator.name }
      : null,
    color: event.color ?? creatorMember?.eventColor ?? calendar.color,
    customColor: event.color ?? null,
    canEdit: writable && hasRole(role, 'editor'),
    canMarkDone: writable && event.category === 'task' && hasRole(role, 'viewer'),
    myInvitation: invitation ? { status: invitation.status } : null,
  };
}

async function viewOne(event, calendar, role, userId) {
  await event.populate('creator', 'name');
  return toView(event, calendar, role, userId);
}

function parseList(value) {
  if (value === undefined) return null;
  const raw = Array.isArray(value) ? value.join(',') : String(value);
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

async function resolveScope(userId, calendarsParam) {
  const ids = parseList(calendarsParam);
  const calendars = new Map();

  if (ids) {
    if (ids.length === 0) throw badRequest('Validation failed', { calendars: 'List at least one calendar id' });
    ids.forEach((id) => assertObjectId(id, 'calendars'));

    const unique = [...new Set(ids)];
    const found = await Calendar.find({ _id: { $in: unique }, 'members.user': userId });
    if (found.length !== unique.length) throw notFound('Calendar not found');

    found.forEach((c) => calendars.set(String(c._id), { calendar: c, role: c.roleOf(userId) }));
    return { calendars, scope: { calendar: { $in: [...calendars.keys()] } } };
  }

  const all = await Calendar.find({ 'members.user': userId });
  all
    .filter((c) => !c.getMember(userId).hidden)
    .forEach((c) => calendars.set(String(c._id), { calendar: c, role: c.roleOf(userId) }));

  return {
    calendars,
    scope: {
      $or: [
        { calendar: { $in: [...calendars.keys()] } },
        {
          calendar: { $nin: all.map((c) => c._id) },
          invitees: { $elemMatch: { user: userId, status: { $ne: 'declined' } } },
        },
      ],
    },
  };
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

async function findAndShape(filter, calendars, userId, { sort, limit }) {
  const events = await Event.find(filter).sort(sort).limit(limit).populate('creator', 'name');

  const missing = [...new Set(events.map((e) => String(e.calendar)))]
    .filter((id) => !calendars.has(id));
  if (missing.length > 0) {
    const others = await Calendar.find({ _id: { $in: missing } });
    others.forEach((c) => calendars.set(String(c._id), { calendar: c, role: INVITEE }));
  }

  return events
    .filter((e) => calendars.has(String(e.calendar)))
    .map((e) => {
      const { calendar, role } = calendars.get(String(e.calendar));
      return toView(e, calendar, role, userId);
    });
}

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
  const { calendars, scope } = await resolveScope(userId, query.calendars);
  await ensureHolidays(calendarDocs(calendars), yearsBetween(from, to));

  const filter = { ...scope, start: { $lt: to }, end: { $gte: from } };
  if (categories) filter.category = { $in: categories };

  return findAndShape(filter, calendars, userId, { sort: { start: 1 }, limit: MAX_RANGE_RESULTS });
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function searchEvents(userId, query) {
  const q = typeof query.q === 'string' ? query.q.trim() : '';
  if (!q) throw badRequest('Validation failed', { q: 'Search text is required' });
  if (q.length > MAX_QUERY_LENGTH) {
    throw badRequest('Validation failed', { q: `Search text must be at most ${MAX_QUERY_LENGTH} characters` });
  }

  const categories = parseCategories(query.categories);
  const { calendars, scope } = await resolveScope(userId, query.calendars);
  await ensureHolidays(calendarDocs(calendars), currentAndNextYear());
  const pattern = new RegExp(escapeRegex(q), 'i');

  const filter = { $and: [scope, { $or: [{ name: pattern }, { description: pattern }] }] };
  if (categories) filter.category = { $in: categories };

  return findAndShape(filter, calendars, userId, { sort: { start: 1 }, limit: MAX_SEARCH_RESULTS });
}

export async function getEvent(eventId, userId) {
  const { event, calendar, role } = await getEventForUser(eventId, userId);
  return viewOne(event, calendar, role, userId);
}

function validateValueTypes(fields) {
  const details = {};
  if ('done' in fields && typeof fields.done !== 'boolean') {
    details.done = 'done must be true or false';
  }
  if ('color' in fields && fields.color !== null
    && !(typeof fields.color === 'string' && HEX_COLOR_REGEX.test(fields.color))) {
    details.color = 'Color must be a hex value like #3b82f6, or null';
  }
  if ('reminderMinutes' in fields && fields.reminderMinutes !== null
    && !REMINDER_MINUTES.includes(fields.reminderMinutes)) {
    details.reminderMinutes = `reminderMinutes must be null or one of: ${REMINDER_MINUTES.join(', ')}`;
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
  return viewOne(event, calendar, role, userId);
}

export async function updateEvent(eventId, userId, body) {
  const { event, calendar, role } = await getEventForUser(eventId, userId);
  if (role === INVITEE) throw forbidden('Invited users cannot change the event');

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
  } else {
    assertCanWriteEvents(calendar, role);
  }

  let targetCalendar = calendar;
  let targetRole = role;
  if (fields.calendar !== undefined && String(fields.calendar) !== String(event.calendar)) {
    ({ calendar: targetCalendar, role: targetRole } = await getCalendarForUser(
      fields.calendar,
      userId,
    ));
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
  if (targetCalendar !== calendar) await moveEventNotes(event._id, targetCalendar._id);
  return viewOne(event, targetCalendar, targetRole, userId);
}

export async function deleteEvent(eventId, userId) {
  const { event, calendar, role } = await getEventForUser(eventId, userId);
  assertCanWriteEvents(calendar, role);
  await event.deleteOne();
  await deleteEventNotes(event._id);
}

const MAX_INVITEES = 50;
const ANSWERS = ['accepted', 'declined'];

function normalizeEmail(email) {
  if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    throw badRequest('Validation failed', { email: 'A valid email is required' });
  }
  return email.trim().toLowerCase();
}

async function reloadAndView(eventId, calendar, role, userId) {
  const event = await Event.findById(eventId);
  if (!event) throw notFound('Event not found');
  return viewOne(event, calendar, role, userId);
}

export async function inviteToEvent(eventId, user, body) {
  const { event, calendar, role } = await getEventForUser(eventId, user._id);
  assertCanWriteEvents(calendar, role);

  const { email: rawEmail } = pickFields(body, ['email']);
  const email = normalizeEmail(rawEmail);

  const invitedUser = await User.findOne({ email });
  if (invitedUser && calendar.getMember(invitedUser._id)) {
    throw conflict('This user is a member of the calendar and already sees the event', {
      email: 'Already a member of this calendar',
    });
  }
  if (event.invitees.length >= MAX_INVITEES) {
    throw badRequest('Validation failed', { email: `At most ${MAX_INVITEES} invitees per event` });
  }

  const { matchedCount } = await Event.updateOne(
    { _id: event._id, 'invitees.email': { $ne: email } },
    { $push: { invitees: { email, user: invitedUser?._id ?? null, status: 'pending' } } },
  );
  if (matchedCount === 0) {
    throw conflict('Already invited', { email: 'This email is already invited' });
  }

  const view = await reloadAndView(event._id, calendar, role, user._id);
  const emailSent = await sendMail(invitationEmail({
    to: email,
    event,
    inviter: user,
    registered: Boolean(invitedUser),
    timeZone: invitedUser?.timezone,
  }));
  return { event: view, emailSent };
}

export async function removeInvitee(eventId, userId, rawEmail) {
  const { event, calendar, role } = await getEventForUser(eventId, userId);
  assertCanWriteEvents(calendar, role);

  const email = normalizeEmail(rawEmail);
  if (!event.invitees.some((i) => i.email === email)) throw notFound('Invitation not found');

  await Event.updateOne({ _id: event._id }, { $pull: { invitees: { email } } });
  return reloadAndView(event._id, calendar, role, userId);
}

export async function answerInvitation(eventId, userId, body) {
  const { event, calendar, role } = await getEventForUser(eventId, userId);

  const { status } = pickFields(body, ['status']);
  if (!ANSWERS.includes(status)) {
    throw badRequest('Validation failed', { status: `Status must be one of: ${ANSWERS.join(', ')}` });
  }
  if (!isInvitedUser(event, userId)) throw notFound('Invitation not found');

  await Event.updateOne(
    { _id: event._id, 'invitees.user': userId },
    { $set: { 'invitees.$.status': status } },
  );
  return reloadAndView(event._id, calendar, role, userId);
}

export async function linkInvitationsToUser(user) {
  await Event.updateMany(
    { invitees: { $elemMatch: { email: user.email, user: null } } },
    { $set: { 'invitees.$[i].user': user._id } },
    { arrayFilters: [{ 'i.email': user.email, 'i.user': null }] },
  );
}

import { Calendar } from '../models/Calendar.js';
import { Event } from '../models/Event.js';
import { HEX_COLOR_REGEX } from '../config/constants.js';
import { badRequest, forbidden } from '../utils/errors.js';
import { pickFields } from '../utils/validate.js';
import { getCalendarForUser } from './access.js';
import { deleteCalendarNotes } from './noteService.js';

// Fields of other members that are safe to show to everyone in the calendar.
const MEMBER_USER_FIELDS = 'name login email avatar';

// Settings shared by all members: only the owner changes them.
const GENERAL_FIELDS = ['name', 'description', 'color'];
// The holidays calendar keeps its name and description.
const HOLIDAYS_GENERAL_FIELDS = ['color'];
// Personal settings of the current member.
const PERSONAL_FIELDS = ['hidden', 'eventColor'];

/**
 * Shapes a calendar for the user who asked for it:
 * - adds that user's own role, hidden flag and event color at the top level;
 * - hides other members' "hidden" flag (it is their private setting).
 * Expects members.user to be populated.
 */
function toView(calendar, userId) {
  const me = calendar.getMember(userId);
  const json = calendar.toJSON();

  return {
    ...json,
    owner: String(calendar.owner?._id ?? calendar.owner),
    members: json.members.map(({ user, role, eventColor }) => ({
      user: {
        _id: user._id,
        name: user.name,
        login: user.login ?? null,
        email: user.email,
        avatar: user.avatar,
      },
      role,
      eventColor: eventColor ?? null,
    })),
    role: me.role,
    hidden: me.hidden,
    eventColor: me.eventColor ?? null,
  };
}

// Populates members and shapes the calendar for this user. Used by memberService too.
export async function viewCalendar(calendar, userId) {
  await calendar.populate('members.user', MEMBER_USER_FIELDS);
  return toView(calendar, userId);
}

export async function listCalendars(userId) {
  const calendars = await Calendar.find({ 'members.user': userId })
    .sort({ isMain: -1, isHolidays: -1, createdAt: 1 })
    .populate('members.user', MEMBER_USER_FIELDS);

  return calendars.map((c) => toView(c, userId));
}

export async function createCalendar(userId, body) {
  const fields = pickFields(body, GENERAL_FIELDS);
  const calendar = await Calendar.create({
    ...fields,
    members: [{ user: userId, role: 'owner' }],
  });

  return viewCalendar(calendar, userId);
}

export async function getCalendar(calendarId, userId) {
  const { calendar } = await getCalendarForUser(calendarId, userId);
  return viewCalendar(calendar, userId);
}

// name / description / color: owner only.
export async function updateCalendar(calendarId, userId, body) {
  const { calendar } = await getCalendarForUser(calendarId, userId, 'owner');

  const fields = pickFields(body, GENERAL_FIELDS);
  if (Object.keys(fields).length === 0) {
    throw badRequest(`Nothing to update: send any of ${GENERAL_FIELDS.join(', ')}`);
  }

  if (calendar.isHolidays) {
    const locked = Object.keys(fields).filter((k) => !HOLIDAYS_GENERAL_FIELDS.includes(k));
    if (locked.length > 0) {
      throw forbidden(`Holidays calendar: only ${HOLIDAYS_GENERAL_FIELDS.join(', ')} can be changed`);
    }
  }

  calendar.set(fields);
  await calendar.save();

  return viewCalendar(calendar, userId);
}

// hidden / eventColor of the current member: any role.
export async function updateMySettings(calendarId, userId, body) {
  const { calendar } = await getCalendarForUser(calendarId, userId);

  const fields = pickFields(body, PERSONAL_FIELDS);
  if (Object.keys(fields).length === 0) {
    throw badRequest(`Nothing to update: send any of ${PERSONAL_FIELDS.join(', ')}`);
  }

  const details = {};
  if ('hidden' in fields && typeof fields.hidden !== 'boolean') {
    details.hidden = 'hidden must be true or false';
  }
  // null resets the color to the calendar's color.
  if ('eventColor' in fields && fields.eventColor !== null
    && !(typeof fields.eventColor === 'string' && HEX_COLOR_REGEX.test(fields.eventColor))) {
    details.eventColor = 'Color must be a hex value like #3b82f6';
  }
  if (Object.keys(details).length > 0) throw badRequest('Validation failed', details);

  if (calendar.isMain && fields.hidden === true) {
    throw forbidden('Main calendar cannot be hidden');
  }

  const me = calendar.getMember(userId);
  if ('hidden' in fields) me.hidden = fields.hidden;
  if ('eventColor' in fields) me.eventColor = fields.eventColor ?? undefined;
  await calendar.save();

  return viewCalendar(calendar, userId);
}

// Owner only; the main and holidays calendars cannot be deleted.
export async function deleteCalendar(calendarId, userId) {
  const { calendar } = await getCalendarForUser(calendarId, userId, 'owner');

  if (calendar.isMain) throw forbidden('Main calendar cannot be deleted');
  if (calendar.isHolidays) throw forbidden('Holidays calendar cannot be deleted');

  // Events first: if the second step fails, we are left with an empty
  // calendar rather than orphaned events pointing to nothing.
  await Event.deleteMany({ calendar: calendar._id });
  await deleteCalendarNotes(calendar._id); // notes on the calendar and on its events
  await calendar.deleteOne();
}

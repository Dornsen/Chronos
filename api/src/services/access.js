import { Calendar } from '../models/Calendar.js';
import { Event } from '../models/Event.js';
import { forbidden, notFound } from '../utils/errors.js';
import { assertObjectId } from '../utils/validate.js';

// Higher number = more rights. A role satisfies every requirement below it.
const ROLE_RANK = Object.freeze({ viewer: 1, editor: 2, owner: 3 });

export function hasRole(role, minRole) {
  return (ROLE_RANK[role] ?? 0) >= ROLE_RANK[minRole];
}

/**
 * Loads a calendar on behalf of a user and checks their role in it.
 *
 * - invalid id                  -> 400
 * - no such calendar / not a member -> 404 (we do not reveal that it exists)
 * - member, but role too low    -> 403
 *
 * Returns { calendar, role } so the caller can make further decisions.
 */
export async function getCalendarForUser(calendarId, userId, minRole = 'viewer') {
  assertObjectId(calendarId, 'calendar');

  const calendar = await Calendar.findById(calendarId);
  const role = calendar?.roleOf(userId) ?? null;

  if (!role) throw notFound('Calendar not found');
  if (!hasRole(role, minRole)) {
    throw forbidden(`This action requires the "${minRole}" role in this calendar`);
  }

  return { calendar, role };
}

/**
 * Loads an event together with its calendar and the user's role in it.
 * Not found and "not a member of its calendar" both give 404 Event not found.
 */
export async function getEventForUser(eventId, userId) {
  assertObjectId(eventId, 'event');

  const event = await Event.findById(eventId);
  const calendar = event ? await Calendar.findById(event.calendar) : null;
  const role = calendar?.roleOf(userId) ?? null;

  if (!role) throw notFound('Event not found');

  return { event, calendar, role };
}

/**
 * Who may create, edit and delete events in a calendar.
 * owner and editor: any event (including ones created by others); viewer: none.
 * The built-in holidays calendar is read-only for everyone.
 */
export function assertCanWriteEvents(calendar, role) {
  if (calendar.isHolidays) throw forbidden('Holidays calendar is read-only');
  if (!hasRole(role, 'editor')) {
    throw forbidden('You need the "editor" role to change events in this calendar');
  }
}

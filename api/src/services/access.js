import { Calendar } from '../models/Calendar.js';
import { Event } from '../models/Event.js';
import { forbidden, notFound } from '../utils/errors.js';
import { assertObjectId } from '../utils/validate.js';

// Higher number = more rights. A role satisfies every requirement below it.
// "invitee" (invited to one event, not a calendar member) has rank 0:
// it passes no calendar role check, so an invitee can only read that event.
const ROLE_RANK = Object.freeze({
  invitee: 0, viewer: 1, editor: 2, owner: 3,
});

export const INVITEE = 'invitee';

export function isInvitedUser(event, userId) {
  return event.invitees.some((i) => i.user && String(i.user) === String(userId));
}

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
 * - calendar member: their calendar role;
 * - invited to this event (any status, so a declined invitation can be re-accepted): "invitee";
 * - anyone else, or no such event: 404 Event not found.
 */
export async function getEventForUser(eventId, userId) {
  assertObjectId(eventId, 'event');

  const event = await Event.findById(eventId);
  const calendar = event ? await Calendar.findById(event.calendar) : null;
  let role = calendar?.roleOf(userId) ?? null;
  if (!role && calendar && isInvitedUser(event, userId)) role = INVITEE;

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

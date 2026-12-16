import { Calendar } from '../models/Calendar.js';
import { Event } from '../models/Event.js';
import { forbidden, notFound } from '../utils/errors.js';
import { assertObjectId } from '../utils/validate.js';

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

export async function getEventForUser(eventId, userId) {
  assertObjectId(eventId, 'event');

  const event = await Event.findById(eventId);
  const calendar = event ? await Calendar.findById(event.calendar) : null;
  let role = calendar?.roleOf(userId) ?? null;
  if (!role && calendar && isInvitedUser(event, userId)) role = INVITEE;

  if (!role) throw notFound('Event not found');

  return { event, calendar, role };
}

export function assertCanWriteEvents(calendar, role) {
  if (calendar.isHolidays) throw forbidden('Holidays calendar is read-only');
  if (!hasRole(role, 'editor')) {
    throw forbidden('You need the "editor" role to change events in this calendar');
  }
}

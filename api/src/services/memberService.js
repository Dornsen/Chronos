import mongoose from 'mongoose';
import { Calendar } from '../models/Calendar.js';
import { User } from '../models/User.js';
import { EMAIL_REGEX } from '../config/constants.js';
import {
  badRequest, conflict, forbidden, notFound,
} from '../utils/errors.js';
import { assertObjectId, pickFields } from '../utils/validate.js';
import { getCalendarForUser } from './access.js';
import { viewCalendar } from './calendarService.js';
import { calendarSharedEmail } from './emails.js';
import { sendMail } from './mailer.js';
import { deleteMemberNotes } from './noteService.js';

// "owner" is never given away: a calendar has exactly one, its creator.
const SHAREABLE_ROLES = ['editor', 'viewer'];
const ROLE_ERROR = `Role must be one of: ${SHAREABLE_ROLES.join(', ')}`;

// The main calendar stays personal; the holidays calendar is generated per user.
function assertShareable(calendar) {
  if (calendar.isMain) throw forbidden('Main calendar cannot be shared');
  if (calendar.isHolidays) throw forbidden('Holidays calendar cannot be shared');
}

// ":userId" in the URL may be "me" (the current user) or a user id.
function resolveMemberId(param, userId) {
  if (param === 'me') return new mongoose.Types.ObjectId(String(userId));
  assertObjectId(param, 'user');
  return new mongoose.Types.ObjectId(param);
}

// Re-reads the calendar after an atomic update and shapes it for the response.
async function reloadAndView(calendarId, userId) {
  const calendar = await Calendar.findById(calendarId);
  if (!calendar) throw notFound('Calendar not found'); // deleted in the meantime
  return viewCalendar(calendar, userId);
}

/**
 * Owner adds a registered user by email as editor or viewer (viewer by default)
 * and the user gets a letter about it.
 * The $ne condition makes "check + add" one atomic step,
 * so two parallel requests cannot add the same person twice.
 * Returns { calendar, emailSent }.
 */
export async function addMember(calendarId, owner, body) {
  const userId = owner._id;
  const { calendar } = await getCalendarForUser(calendarId, userId, 'owner');
  assertShareable(calendar);

  const { email, role = 'viewer' } = pickFields(body, ['email', 'role']);
  const details = {};
  if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    details.email = 'A valid email is required';
  }
  if (!SHAREABLE_ROLES.includes(role)) details.role = ROLE_ERROR;
  if (Object.keys(details).length > 0) throw badRequest('Validation failed', details);

  const user = await User.findOne({ email: email.trim().toLowerCase() });
  if (!user) throw notFound('User not found', { email: 'No user with this email' });

  const { matchedCount } = await Calendar.updateOne(
    { _id: calendar._id, 'members.user': { $ne: user._id } },
    { $push: { members: { user: user._id, role } } },
  );
  if (matchedCount === 0) {
    throw conflict('User is already a member', { email: 'This user is already a member' });
  }

  const view = await reloadAndView(calendar._id, userId);
  const emailSent = await sendMail(calendarSharedEmail({
    to: user.email, calendar, owner, role,
  }));
  return { calendar: view, emailSent };
}

// Owner switches a member between editor and viewer.
export async function changeMemberRole(calendarId, userId, memberParam, body) {
  const { calendar } = await getCalendarForUser(calendarId, userId, 'owner');
  const targetId = resolveMemberId(memberParam, userId);

  const { role } = pickFields(body, ['role']);
  if (!SHAREABLE_ROLES.includes(role)) throw badRequest('Validation failed', { role: ROLE_ERROR });

  const member = calendar.getMember(targetId);
  if (!member) throw notFound('Member not found');
  if (member.role === 'owner') throw forbidden('The owner role cannot be changed');

  // Positional "$" updates exactly the matched member; the owner can never match.
  await Calendar.updateOne(
    { _id: calendar._id, members: { $elemMatch: { user: targetId, role: { $ne: 'owner' } } } },
    { $set: { 'members.$.role': role } },
  );

  return reloadAndView(calendar._id, userId);
}

/**
 * Two cases on one route:
 * - the target is me: leaving the calendar (any role except owner);
 * - the target is someone else: removing a member (owner only).
 * Events the member created stay in the calendar.
 * Returns the updated calendar, or null when the user left (they no longer see it).
 */
export async function removeMember(calendarId, userId, memberParam) {
  const targetId = resolveMemberId(memberParam, userId);
  const leaving = targetId.equals(userId);

  const { calendar, role } = await getCalendarForUser(calendarId, userId, leaving ? 'viewer' : 'owner');

  if (leaving && role === 'owner') {
    throw forbidden('The owner cannot leave the calendar: delete it instead');
  }
  if (!leaving && !calendar.getMember(targetId)) throw notFound('Member not found');

  await Calendar.updateOne(
    { _id: calendar._id },
    { $pull: { members: { user: targetId, role: { $ne: 'owner' } } } },
  );
  // Their personal notes on this calendar and its events go with them.
  await deleteMemberNotes(calendar._id, targetId);

  return leaving ? null : reloadAndView(calendar._id, userId);
}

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

const SHAREABLE_ROLES = ['editor', 'viewer'];
const ROLE_ERROR = `Role must be one of: ${SHAREABLE_ROLES.join(', ')}`;

function assertShareable(calendar) {
  if (calendar.isMain) throw forbidden('Main calendar cannot be shared');
  if (calendar.isHolidays) throw forbidden('Holidays calendar cannot be shared');
}

function resolveMemberId(param, userId) {
  if (param === 'me') return new mongoose.Types.ObjectId(String(userId));
  assertObjectId(param, 'user');
  return new mongoose.Types.ObjectId(param);
}

async function reloadAndView(calendarId, userId) {
  const calendar = await Calendar.findById(calendarId);
  if (!calendar) throw notFound('Calendar not found');
  return viewCalendar(calendar, userId);
}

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

export async function changeMemberRole(calendarId, userId, memberParam, body) {
  const { calendar } = await getCalendarForUser(calendarId, userId, 'owner');
  const targetId = resolveMemberId(memberParam, userId);

  const { role } = pickFields(body, ['role']);
  if (!SHAREABLE_ROLES.includes(role)) throw badRequest('Validation failed', { role: ROLE_ERROR });

  const member = calendar.getMember(targetId);
  if (!member) throw notFound('Member not found');
  if (member.role === 'owner') throw forbidden('The owner role cannot be changed');

  await Calendar.updateOne(
    { _id: calendar._id, members: { $elemMatch: { user: targetId, role: { $ne: 'owner' } } } },
    { $set: { 'members.$.role': role } },
  );

  return reloadAndView(calendar._id, userId);
}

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
  await deleteMemberNotes(calendar._id, targetId);

  return leaving ? null : reloadAndView(calendar._id, userId);
}

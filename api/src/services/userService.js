import { Calendar } from '../models/Calendar.js';
import { Event } from '../models/Event.js';
import { MoodEntry } from '../models/MoodEntry.js';
import { Note } from '../models/Note.js';
import { User } from '../models/User.js';
import {
  MAX_FEELING_LENGTH, MAX_FEELINGS_IN_LIST, TIME_OF_DAY_REGEX,
} from '../config/constants.js';
import { isValidTimeZone } from '../utils/dates.js';
import { badRequest, conflict } from '../utils/errors.js';
import { pickFields } from '../utils/validate.js';
import { assertPassword, assertRegionSupported } from './authService.js';
import { switchHolidayCountry } from './holidayService.js';

// email and password are not here: changing them needs extra checks (later stage).
// timezone: the browser's IANA zone ("Europe/Kyiv"); decides what "today" is for the mood tracker.
const PROFILE_FIELDS = ['name', 'login', 'region', 'avatar', 'timezone'];

// Rejects values Mongoose would cast or store as is (null region, number login...).
function validateTypes(fields) {
  const details = {};
  ['name', 'login', 'region']
    .filter((key) => key in fields && (typeof fields[key] !== 'string' || !fields[key].trim()))
    .forEach((key) => { details[key] = `${key} must be a non-empty string`; });
  // null removes the avatar.
  if ('avatar' in fields && fields.avatar !== null && typeof fields.avatar !== 'string') {
    details.avatar = 'avatar must be a string or null';
  }
  if ('timezone' in fields && !isValidTimeZone(fields.timezone)) {
    details.timezone = 'timezone must be an IANA time zone like Europe/Kyiv';
  }
  if (Object.keys(details).length > 0) throw badRequest('Validation failed', details);
}

/**
 * Updates the current user's profile. `user` is the document loaded by requireAuth.
 * A new region switches the holidays calendar to that country.
 */
export async function updateMe(user, body) {
  const fields = pickFields(body, PROFILE_FIELDS);
  if (Object.keys(fields).length === 0) {
    throw badRequest(`Nothing to update: send any of ${PROFILE_FIELDS.join(', ')}`);
  }
  validateTypes(fields);

  const oldRegion = user.region;
  user.set({ ...fields, ...('avatar' in fields && { avatar: fields.avatar ?? undefined }) });

  // Schema rules (lengths, login and region format) + normalization (lowercase, uppercase).
  await user.validate();

  if (user.isModified('login') && await User.exists({ login: user.login, _id: { $ne: user._id } })) {
    throw conflict('Login is already taken', { login: 'Login is already taken' });
  }
  const regionChanged = user.region !== oldRegion;
  if (regionChanged) await assertRegionSupported(user.region);

  await user.save();

  if (regionChanged) await switchHolidayCountry(user);
  return user;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const MOOD_FLAGS = ['enabled', 'showOnMonth', 'yearMap', 'checkIn'];
const MOOD_SETTINGS = [...MOOD_FLAGS, 'checkInTime', 'feelings'];

// Trimmed, without duplicates (case-insensitive), the first spelling wins.
function parseFeelings(list, details) {
  if (!Array.isArray(list) || list.some((f) => typeof f !== 'string' || !f.trim())) {
    Object.assign(details, { 'mood.feelings': 'feelings must be a list of non-empty strings' });
    return null;
  }
  const trimmed = list.map((f) => f.trim());
  const lower = trimmed.map((f) => f.toLowerCase());
  const unique = trimmed.filter((f, i) => lower.indexOf(lower[i]) === i);
  if (unique.some((f) => f.length > MAX_FEELING_LENGTH)) {
    Object.assign(details, { 'mood.feelings': `A feeling must be at most ${MAX_FEELING_LENGTH} characters` });
  } else if (unique.length > MAX_FEELINGS_IN_LIST) {
    Object.assign(details, { 'mood.feelings': `At most ${MAX_FEELINGS_IN_LIST} feelings in the list` });
  }
  return unique;
}

/**
 * PATCH /users/me/settings { mood: { enabled?, showOnMonth?, yearMap?, checkIn?,
 * checkInTime?, feelings? } }. Only the keys sent change.
 * Turning the tracker off hides it; the history stays (DELETE /mood removes it).
 */
export async function updateSettings(user, body) {
  const { mood } = pickFields(body, ['mood']);
  if (!mood || typeof mood !== 'object' || Array.isArray(mood)) {
    throw badRequest('Validation failed', { mood: `Send mood with any of: ${MOOD_SETTINGS.join(', ')}` });
  }
  const fields = pickFields(mood, MOOD_SETTINGS);
  if (Object.keys(fields).length === 0) {
    throw badRequest(`Nothing to update: send mood with any of ${MOOD_SETTINGS.join(', ')}`);
  }

  const details = {};
  MOOD_FLAGS
    .filter((key) => key in fields && typeof fields[key] !== 'boolean')
    .forEach((key) => { details[`mood.${key}`] = `${key} must be true or false`; });
  if ('checkInTime' in fields
    && (typeof fields.checkInTime !== 'string' || !TIME_OF_DAY_REGEX.test(fields.checkInTime))) {
    details['mood.checkInTime'] = 'checkInTime must look like 21:00';
  }
  if ('feelings' in fields) fields.feelings = parseFeelings(fields.feelings, details);
  if (Object.keys(details).length > 0) throw badRequest('Validation failed', details);

  Object.entries(fields).forEach(([key, value]) => user.set(`settings.mood.${key}`, value));
  await user.save();
  return user;
}

// ---------------------------------------------------------------------------
// Deleting the account
// ---------------------------------------------------------------------------

/**
 * DELETE /users/me { password }: removes the user and everything that is theirs.
 * - calendars they own (main, holidays and shared ones) with all events and notes in them:
 *   other members lose those calendars;
 * - their membership in other calendars, and their notes there;
 * - invitations sent to their email;
 * - mood history and all their notes.
 * Events they created in other people's calendars stay (shown without a creator).
 * The user goes last: if a step fails, the account still exists and can be deleted again.
 */
export async function deleteAccount(user, body) {
  await assertPassword(user._id, pickFields(body, ['password']).password, 'password');
  const userId = user._id;

  const owned = await Calendar.find({ members: { $elemMatch: { user: userId, role: 'owner' } } })
    .select('_id');
  const ownedIds = owned.map((c) => c._id);

  await Event.deleteMany({ calendar: { $in: ownedIds } });
  await Note.deleteMany({ calendar: { $in: ownedIds } }); // everyone's notes in those calendars
  await Calendar.deleteMany({ _id: { $in: ownedIds } });

  await Calendar.updateMany({ 'members.user': userId }, { $pull: { members: { user: userId } } });
  await Event.updateMany(
    { 'invitees.email': user.email },
    { $pull: { invitees: { email: user.email } } },
  );
  await MoodEntry.deleteMany({ user: userId });
  await Note.deleteMany({ author: userId });

  await User.deleteOne({ _id: userId });
}

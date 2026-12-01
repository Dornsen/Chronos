import { User } from '../models/User.js';
import { badRequest, conflict } from '../utils/errors.js';
import { pickFields } from '../utils/validate.js';
import { assertRegionSupported } from './authService.js';
import { switchHolidayCountry } from './holidayService.js';

// email and password are not here: changing them needs extra checks (later stage).
const PROFILE_FIELDS = ['name', 'login', 'region', 'avatar'];

// Rejects values Mongoose would cast or store as is (null region, number login...).
function validateTypes(fields) {
  const details = {};
  for (const key of ['name', 'login', 'region']) {
    if (key in fields && (typeof fields[key] !== 'string' || !fields[key].trim())) {
      details[key] = `${key} must be a non-empty string`;
    }
  }
  // null removes the avatar.
  if ('avatar' in fields && fields.avatar !== null && typeof fields.avatar !== 'string') {
    details.avatar = 'avatar must be a string or null';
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

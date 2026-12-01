import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { DEFAULT_REGION } from '../config/constants.js';
import { User } from '../models/User.js';
import { Calendar } from '../models/Calendar.js';
import { badRequest, conflict, unauthorized } from '../utils/errors.js';
import { currentAndNextYear, ensureHolidays, isCountrySupported } from './holidayService.js';
import { linkInvitationsToUser } from './eventService.js';

const BCRYPT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 72; // bcrypt ignores everything after 72 bytes
const HOLIDAYS_COLOR = '#ef4444';

// Compared against when the user is unknown, so login time does not reveal it.
const DUMMY_HASH = bcrypt.hashSync('chronos-dummy-password', BCRYPT_ROUNDS);

export function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, env.jwtSecret);
  } catch {
    throw unauthorized('Invalid or expired token');
  }
}

function validatePassword(password) {
  if (typeof password !== 'string') {
    throw badRequest('Validation failed', { password: 'Password is required' });
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw badRequest('Validation failed', {
      password: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
    });
  }
  if (Buffer.byteLength(password) > MAX_PASSWORD_LENGTH) {
    throw badRequest('Validation failed', {
      password: `Password must be at most ${MAX_PASSWORD_LENGTH} bytes`,
    });
  }
}

async function createDefaultCalendars(user) {
  const member = { user: user._id, role: 'owner' };

  const [, holidays] = await Calendar.create([
    { name: 'My calendar', isMain: true, members: [member] },
    {
      name: `Holidays (${user.region})`,
      description: 'National holidays in your region',
      color: HOLIDAYS_COLOR,
      isHolidays: true,
      holidayCountry: user.region,
      holidayYears: [],
      members: [member],
    },
  ]);
  return holidays;
}

// Shared with PATCH /users/me.
export async function assertRegionSupported(region) {
  if (!(await isCountrySupported(region))) {
    throw badRequest('Validation failed', { region: 'Holidays are not available for this country' });
  }
}

// The schema can't require login (old users have none), so new ones are checked here.
function validateLoginPresent(login) {
  if (typeof login !== 'string' || !login.trim()) {
    throw badRequest('Validation failed', { login: 'Login is required' });
  }
}

async function assertNotTaken(user) {
  const [emailTaken, loginTaken] = await Promise.all([
    User.exists({ email: user.email }),
    User.exists({ login: user.login }),
  ]);

  const details = {};
  if (emailTaken) details.email = 'Email is already registered';
  if (loginTaken) details.login = 'Login is already taken';

  if (emailTaken && loginTaken) throw conflict('Email and login are already taken', details);
  if (emailTaken) throw conflict(details.email, details);
  if (loginTaken) throw conflict(details.login, details);
}

export async function register({ email, login, password, name, region } = {}) {
  validateLoginPresent(login);
  validatePassword(password);

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = new User({ email, login, passwordHash, name, region: region || DEFAULT_REGION });

  // Validates the fields (and lowercases email/login) before anything is written.
  await user.validate();
  await assertNotTaken(user);
  await assertRegionSupported(user.region);

  await user.save();

  let holidaysCalendar;
  try {
    holidaysCalendar = await createDefaultCalendars(user);
  } catch (err) {
    // Standalone MongoDB has no transactions: roll the user back by hand.
    await Promise.all([
      User.deleteOne({ _id: user._id }),
      Calendar.deleteMany({ 'members.user': user._id }),
    ]);
    throw err;
  }

  // Fill this and next year right away. Never throws: if the holidays API is down,
  // the user is registered anyway and GET /events fills them in later.
  await ensureHolidays([holidaysCalendar], currentAndNextYear());

  // Invitations sent to this email before the account existed. Not critical for
  // signing up, so a failure here is only logged.
  try {
    await linkInvitationsToUser(user);
  } catch (err) {
    console.error('Linking invitations failed:', err);
  }

  return { user, token: signToken(user._id) };
}

/**
 * `login` holds either a login or an email: logins never contain "@".
 * The old `{ email, password }` body still works, so older clients keep logging in.
 */
export async function login({ login: identifier, email, password } = {}) {
  const value = identifier ?? email;
  if (typeof value !== 'string' || !value.trim() || typeof password !== 'string') {
    throw badRequest('Validation failed', { login: 'Login (or email) and password are required' });
  }

  const normalized = value.trim().toLowerCase();
  const query = normalized.includes('@') ? { email: normalized } : { login: normalized };

  const user = await User.findOne(query).select('+passwordHash');
  const matches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !matches) throw unauthorized('Invalid login or password');

  return { user, token: signToken(user._id) };
}

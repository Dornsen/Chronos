import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { DEFAULT_REGION } from '../config/constants.js';
import { User } from '../models/User.js';
import { Calendar } from '../models/Calendar.js';
import {
  badRequest, conflict, forbidden, notFound, tooManyRequests, unauthorized,
} from '../utils/errors.js';
import { pickFields } from '../utils/validate.js';
import { currentAndNextYear, ensureHolidays, isCountrySupported } from './holidayService.js';
import { linkInvitationsToUser } from './eventService.js';
import { verificationEmail } from './emails.js';
import { sendMail } from './mailer.js';

const BCRYPT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 72; // bcrypt ignores everything after 72 bytes
const HOLIDAYS_COLOR = '#ef4444';
const VERIFY_LINK_HOURS = 24;
const RESEND_COOLDOWN_SECONDS = 60;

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

// field: where the error goes in `details` (password on sign-up, newPassword on change).
function validatePassword(password, field = 'password') {
  if (typeof password !== 'string') {
    throw badRequest('Validation failed', { [field]: 'Password is required' });
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw badRequest('Validation failed', {
      [field]: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
    });
  }
  if (Buffer.byteLength(password) > MAX_PASSWORD_LENGTH) {
    throw badRequest('Validation failed', {
      [field]: `Password must be at most ${MAX_PASSWORD_LENGTH} bytes`,
    });
  }
}

/**
 * Checks the password of a signed-in user (before changing it or deleting the account).
 * A wrong password is 400 with details[field], not 401: the session itself is fine,
 * and 401 would make the frontend log the user out.
 */
export async function assertPassword(userId, password, field) {
  const user = await User.findById(userId).select('+passwordHash');
  const ok = typeof password === 'string' && password !== ''
    && await bcrypt.compare(password, user.passwordHash);
  if (!ok) throw badRequest('Validation failed', { [field]: 'Wrong password' });
}

/**
 * Tokens issued before this moment stop working (requireAuth checks it).
 * Whole seconds, like the token's `iat`, so the token issued right after still works.
 */
const sessionsResetAt = () => new Date(Math.floor(Date.now() / 1000) * 1000);

/**
 * PATCH /users/me/password: every other session (old tokens) is signed out;
 * the answer has a fresh token for this one.
 */
export async function changePassword(user, body) {
  const { currentPassword, newPassword } = pickFields(body, ['currentPassword', 'newPassword']);
  await assertPassword(user._id, currentPassword, 'currentPassword');
  validatePassword(newPassword, 'newPassword');
  if (newPassword === currentPassword) {
    throw badRequest('Validation failed', { newPassword: 'The new password must differ from the current one' });
  }

  user.set({
    passwordHash: await bcrypt.hash(newPassword, BCRYPT_ROUNDS),
    passwordChangedAt: sessionsResetAt(),
  });
  await user.save();
  return { user, token: signToken(user._id) };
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
function validateLoginPresent(value) {
  if (typeof value !== 'string' || !value.trim()) {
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

/**
 * Invitations sent to this email before the account existed now point to the user.
 * Done only for a confirmed email: otherwise anyone could sign up with someone
 * else's address and collect their invitations. A failure is only logged.
 */
async function linkInvitations(user) {
  try {
    await linkInvitationsToUser(user);
  } catch (err) {
    console.error('Linking invitations failed:', err);
  }
}

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

/**
 * Creates a new confirmation token (the previous link stops working) and returns it.
 * extraFilter: an extra condition (the resend cooldown); null if it did not match.
 */
async function issueVerifyToken(userId, extraFilter = {}) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const { modifiedCount } = await User.updateOne(
    { _id: userId, emailVerified: false, ...extraFilter },
    {
      $set: {
        emailVerifyTokenHash: hashToken(token),
        emailVerifyExpires: new Date(now.getTime() + VERIFY_LINK_HOURS * 3_600_000),
        emailVerifySentAt: now,
      },
    },
  );
  return modifiedCount === 1 ? token : null;
}

function sendVerificationEmail(user, token) {
  const url = `${env.apiPublicUrl}/api/auth/verify-email?token=${token}`;
  return sendMail(verificationEmail({
    to: user.email, name: user.name, url, hours: VERIFY_LINK_HOURS,
  }));
}

export async function register({
  email, login: userLogin, password, name, region,
} = {}) {
  validateLoginPresent(userLogin);
  validatePassword(password);

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = new User({
    email, login: userLogin, passwordHash, name, region: region || DEFAULT_REGION,
  });

  // Validates the fields (and lowercases email/login) before anything is written.
  // Without email confirmation (EMAIL_VERIFICATION=off) the account is ready at once.
  user.emailVerified = !env.emailVerification;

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

  if (user.emailVerified) {
    await linkInvitations(user);
    return { user, token: signToken(user._id), verificationRequired: false };
  }

  // No token yet: the user logs in after opening the link from the letter.
  const emailSent = await sendVerificationEmail(user, await issueVerifyToken(user._id));
  return { user, emailSent, verificationRequired: true };
}

// A login or an email (logins never contain "@").
function identifierQuery(value) {
  const normalized = value.trim().toLowerCase();
  return normalized.includes('@') ? { email: normalized } : { login: normalized };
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

  const user = await User.findOne(identifierQuery(value)).select('+passwordHash');
  const matches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !matches) throw unauthorized('Invalid login or password');

  // Checked after the password, so this answer does not tell strangers
  // whether an account exists.
  if (!user.emailVerified) {
    throw forbidden('Email is not confirmed', {
      email: `Open the link we sent to ${user.email}, or ask for a new letter`,
    });
  }

  return { user, token: signToken(user._id) };
}

/**
 * The link from the letter was opened.
 * Returns 'verified', 'expired' or 'invalid' (the controller turns it into a redirect).
 * Opening the same link again after success still says 'verified'.
 */
export async function verifyEmail(token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return 'invalid';

  const user = await User.findOne({ emailVerifyTokenHash: hashToken(token) }).select('+emailVerifyExpires');
  if (!user) return 'invalid';
  if (user.emailVerified) return 'verified';
  if (user.emailVerifyExpires < new Date()) return 'expired';

  // Two clicks at once confirm (and link invitations) only once.
  const { modifiedCount } = await User.updateOne(
    { _id: user._id, emailVerified: false },
    { $set: { emailVerified: true } },
  );
  if (modifiedCount === 1) await linkInvitations(user);
  return 'verified';
}

// "Send the letter again": by login or email, at most once a minute.
export async function resendVerification({ login: identifier, email } = {}) {
  const value = identifier ?? email;
  if (typeof value !== 'string' || !value.trim()) {
    throw badRequest('Validation failed', { login: 'Login or email is required' });
  }

  const user = await User.findOne(identifierQuery(value));
  if (!user) throw notFound('User not found', { login: 'No account with this login or email' });
  if (user.emailVerified) throw conflict('Email is already confirmed');

  const cooldownStart = new Date(Date.now() - RESEND_COOLDOWN_SECONDS * 1000);
  const token = await issueVerifyToken(user._id, {
    $or: [{ emailVerifySentAt: { $lte: cooldownStart } }, { emailVerifySentAt: null }],
  });
  if (!token) {
    throw tooManyRequests(`You can ask for a new letter once in ${RESEND_COOLDOWN_SECONDS} seconds`);
  }

  return { emailSent: await sendVerificationEmail(user, token) };
}

/**
 * Accounts created before email confirmation existed have no emailVerified field:
 * they keep working. Runs on server start, does nothing the second time.
 */
export async function markExistingUsersVerified() {
  const { modifiedCount } = await User.updateMany(
    { emailVerified: { $exists: false } },
    { $set: { emailVerified: true } },
  );
  if (modifiedCount > 0) console.log(`Marked ${modifiedCount} existing user(s) as email-confirmed`);
}

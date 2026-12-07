import {
  describe, it, before, after, beforeEach,
} from 'node:test';
import assert from 'node:assert/strict';
import { Calendar } from '../src/models/Calendar.js';
import { User } from '../src/models/User.js';
import { env } from '../src/config/env.js';
import {
  startTestServer,
  clearDb,
  makeRequest,
  registerUser,
  outbox,
  takeVerificationLink,
  openVerificationLink,
} from './helpers.js';

let server;
let request;

before(async () => {
  server = await startTestServer();
  request = makeRequest(server.baseUrl);
});

after(async () => {
  await server.close();
});

beforeEach(clearDb);

const validUser = {
  email: 'Ann@Example.com',
  login: 'Ann_Lee',
  password: 'password123',
  name: 'Ann',
};

describe('POST /auth/register', () => {
  it('creates an unconfirmed user: no token yet, a confirmation letter is sent', async () => {
    const res = await request('POST', '/auth/register', { body: validUser });

    assert.equal(res.status, 201);
    assert.equal(res.body.token, undefined);
    assert.equal(res.body.verificationRequired, true);
    assert.equal(res.body.emailSent, false); // no SMTP in tests
    assert.equal(res.body.user.emailVerified, false);
    assert.equal(res.body.user.emailVerifyTokenHash, undefined);
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0].to, 'ann@example.com');
    assert.equal(res.body.user.email, 'ann@example.com'); // normalized
    assert.equal(res.body.user.login, 'ann_lee'); // normalized
    assert.equal(res.body.user.name, 'Ann');
    assert.equal(res.body.user.region, 'UA'); // default
    assert.equal(res.body.user.passwordHash, undefined);
  });

  it('creates the main calendar and the holidays calendar', async () => {
    const res = await request('POST', '/auth/register', { body: { ...validUser, region: 'de' } });
    const calendars = await Calendar.find({ 'members.user': res.body.user._id });

    assert.equal(calendars.length, 2);

    const main = calendars.find((c) => c.isMain);
    const holidays = calendars.find((c) => c.isHolidays);
    assert.ok(main);
    assert.ok(holidays);
    assert.equal(holidays.name, 'Holidays (DE)');
    for (const c of calendars) assert.equal(c.roleOf(res.body.user._id), 'owner');
  });

  it('rejects a duplicate email with 409, ignoring case', async () => {
    await request('POST', '/auth/register', { body: validUser });
    const res = await request('POST', '/auth/register', {
      body: { ...validUser, email: 'ANN@example.com' },
    });

    assert.equal(res.status, 409);
    assert.equal(await User.countDocuments(), 1);
  });

  it('rejects a duplicate email with details.email', async () => {
    await request('POST', '/auth/register', { body: validUser });
    const res = await request('POST', '/auth/register', {
      body: { ...validUser, login: 'other_login' },
    });

    assert.equal(res.status, 409);
    assert.ok(res.body.details.email);
    assert.equal(res.body.details.login, undefined);
  });

  it('rejects a duplicate login with 409 and details.login, ignoring case', async () => {
    await request('POST', '/auth/register', { body: validUser });
    const res = await request('POST', '/auth/register', {
      body: { ...validUser, email: 'other@example.com', login: 'ANN_LEE' },
    });

    assert.equal(res.status, 409);
    assert.ok(res.body.details.login);
    assert.equal(res.body.details.email, undefined);
    assert.equal(await User.countDocuments(), 1);
  });

  it('reports both fields when email and login are taken', async () => {
    await request('POST', '/auth/register', { body: validUser });
    const res = await request('POST', '/auth/register', { body: validUser });

    assert.equal(res.status, 409);
    assert.ok(res.body.details.email);
    assert.ok(res.body.details.login);
  });

  it('lets several old users without a login coexist (sparse unique index)', async () => {
    await User.create([
      { email: 'old1@example.com', passwordHash: 'x', name: 'Old One' },
      { email: 'old2@example.com', passwordHash: 'x', name: 'Old Two' },
    ]);
    const res = await request('POST', '/auth/register', { body: validUser });

    assert.equal(res.status, 201);
    assert.equal(await User.countDocuments(), 3);
  });

  const invalidCases = [
    ['missing login', { login: undefined }, 'login'],
    ['empty login', { login: '   ' }, 'login'],
    ['non-string login', { login: 12345 }, 'login'],
    ['too short login', { login: 'ab' }, 'login'],
    ['too long login', { login: 'a'.repeat(31) }, 'login'],
    ['login with a space', { login: 'ann lee' }, 'login'],
    ['login with "@"', { login: 'ann@lee' }, 'login'],
    ['login with cyrillic', { login: 'анна' }, 'login'],
    ['missing email', { email: undefined }, 'email'],
    ['invalid email', { email: 'not-an-email' }, 'email'],
    ['missing password', { password: undefined }, 'password'],
    ['short password', { password: 'short' }, 'password'],
    ['password over 72 bytes', { password: 'я'.repeat(40) }, 'password'], // 40 chars, 80 bytes
    ['missing name', { name: undefined }, 'name'],
    ['too short name', { name: 'A' }, 'name'],
    ['invalid region', { region: 'Ukraine' }, 'region'],
  ];

  for (const [title, override, field] of invalidCases) {
    it(`returns 400 for ${title}`, async () => {
      const res = await request('POST', '/auth/register', { body: { ...validUser, ...override } });

      assert.equal(res.status, 400);
      assert.equal(res.body.error, 'Validation failed');
      assert.ok(res.body.details[field], `expected details.${field}, got ${JSON.stringify(res.body.details)}`);
    });
  }

  it('does not create calendars when validation fails', async () => {
    await request('POST', '/auth/register', { body: { ...validUser, name: 'A' } });
    assert.equal(await Calendar.countDocuments(), 0);
  });
});

describe('POST /auth/login', () => {
  it('accepts a login in the "login" field (case-insensitive)', async () => {
    await registerUser(request, validUser);
    const res = await request('POST', '/auth/login', {
      body: { login: '  ANN_lee ', password: validUser.password },
    });

    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.user.login, 'ann_lee');
    assert.equal(res.body.user.passwordHash, undefined);
  });

  it('accepts an email in the "login" field', async () => {
    await registerUser(request, validUser);
    const res = await request('POST', '/auth/login', {
      body: { login: 'ANN@EXAMPLE.COM', password: validUser.password },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, 'ann@example.com');
  });

  it('still accepts the old { email, password } body', async () => {
    await registerUser(request, validUser);
    const res = await request('POST', '/auth/login', {
      body: { email: 'ANN@EXAMPLE.COM', password: validUser.password },
    });

    assert.equal(res.status, 200);
    assert.ok(res.body.token);
  });

  it('lets an old user without a login sign in by email', async () => {
    const { user } = await registerUser(request, { email: 'old@example.com' });
    await User.updateOne({ _id: user._id }, { $unset: { login: 1 } });

    const res = await request('POST', '/auth/login', {
      body: { login: 'old@example.com', password: 'password123' },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.user.login, undefined);
  });

  it('answers the same 401 for a wrong password and an unknown login', async () => {
    await registerUser(request, validUser);

    const wrongPassword = await request('POST', '/auth/login', {
      body: { login: validUser.login, password: 'wrong-password' },
    });
    const unknownLogin = await request('POST', '/auth/login', {
      body: { login: 'nobody_here', password: validUser.password },
    });

    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownLogin.status, 401);
    assert.deepEqual(wrongPassword.body, unknownLogin.body);
  });

  it('answers the same 401 for a wrong password and an unknown email', async () => {
    await request('POST', '/auth/register', { body: validUser });

    const wrongPassword = await request('POST', '/auth/login', {
      body: { email: validUser.email, password: 'wrong-password' },
    });
    const unknownEmail = await request('POST', '/auth/login', {
      body: { email: 'nobody@example.com', password: validUser.password },
    });

    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.deepEqual(wrongPassword.body, unknownEmail.body);
  });

  it('returns 400 when fields are missing', async () => {
    const noPassword = await request('POST', '/auth/login', { body: { email: 'a@b.com' } });
    const noLogin = await request('POST', '/auth/login', { body: { password: 'password123' } });
    const emptyLogin = await request('POST', '/auth/login', { body: { login: ' ', password: 'password123' } });

    for (const res of [noPassword, noLogin, emptyLogin]) {
      assert.equal(res.status, 400);
      assert.ok(res.body.details.login);
    }
  });
});

describe('GET /auth/me', () => {
  it('returns the current user for a valid token', async () => {
    const { user, token } = await registerUser(request);
    const res = await request('GET', '/auth/me', { token });

    assert.equal(res.status, 200);
    assert.equal(res.body.user._id, user._id);
  });

  it('returns 401 without a token', async () => {
    const res = await request('GET', '/auth/me');
    assert.equal(res.status, 401);
  });

  it('returns 401 for a malformed token', async () => {
    const res = await request('GET', '/auth/me', { token: 'not.a.jwt' });
    assert.equal(res.status, 401);
  });

  it('returns 401 when the user was deleted after the token was issued', async () => {
    const { user, token } = await registerUser(request);
    await User.deleteOne({ _id: user._id });

    const res = await request('GET', '/auth/me', { token });
    assert.equal(res.status, 401);
  });
});

describe('general errors', () => {
  it('returns 400 for a malformed JSON body', async () => {
    const res = await request('POST', '/auth/login', { raw: '{"email": ' });
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Malformed JSON body');
  });

  it('returns 404 for an unknown route', async () => {
    const res = await request('GET', '/does-not-exist');
    assert.equal(res.status, 404);
  });

  it('GET /health works', async () => {
    const res = await request('GET', '/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok'); // details: test/account.test.js
  });
});

describe('email confirmation', () => {
  const signUp = () => request('POST', '/auth/register', { body: validUser });
  const logIn = () => request('POST', '/auth/login', { body: { login: validUser.login, password: validUser.password } });
  const resend = (body) => request('POST', '/auth/resend-verification', { body });
  const open = (link) => openVerificationLink(server.baseUrl, link);

  it('login is refused with 403 until the email is confirmed', async () => {
    await signUp();
    const res = await logIn();

    assert.equal(res.status, 403);
    assert.equal(res.body.error, 'Email is not confirmed');
    assert.match(res.body.details.email, /ann@example\.com/);
  });

  it('a wrong password still answers 401, not 403 (does not reveal the account)', async () => {
    await signUp();
    const res = await request('POST', '/auth/login', { body: { login: validUser.login, password: 'wrong-password' } });
    assert.equal(res.status, 401);
  });

  it('the letter links to the API; opening it confirms and redirects to the login page', async () => {
    await signUp();
    const letter = outbox[0];
    assert.equal(letter.subject, 'Confirm your email for Chronos');
    assert.match(letter.text, /Hi Ann!/);
    assert.match(letter.text, /24 hours/);

    const link = takeVerificationLink('ann@example.com');
    assert.ok(link.startsWith(`${env.apiPublicUrl}/api/auth/verify-email?token=`));

    assert.equal(await open(link), `${env.clientOrigin}/login?verified=1`);
    assert.equal((await User.findOne({ email: 'ann@example.com' })).emailVerified, true);

    const res = await logIn();
    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.user.emailVerified, true);
  });

  it('opening the link twice says verified both times', async () => {
    await signUp();
    const link = takeVerificationLink('ann@example.com');
    await open(link);
    assert.equal(await open(link), `${env.clientOrigin}/login?verified=1`);
  });

  it('a wrong or missing token redirects with reason=invalid', async () => {
    await signUp();
    for (const search of [`?token=${'a'.repeat(64)}`, '?token=xyz', '']) {
      const res = await fetch(`${server.baseUrl}/auth/verify-email${search}`, { redirect: 'manual' });
      assert.equal(res.status, 302);
      assert.equal(res.headers.get('location'), `${env.clientOrigin}/login?verified=0&reason=invalid`);
    }
    assert.equal((await User.findOne({ email: 'ann@example.com' })).emailVerified, false);
  });

  it('an expired link redirects with reason=expired', async () => {
    await signUp();
    const link = takeVerificationLink('ann@example.com');
    await User.updateOne({ email: 'ann@example.com' }, { $set: { emailVerifyExpires: new Date(Date.now() - 1000) } });

    assert.equal(await open(link), `${env.clientOrigin}/login?verified=0&reason=expired`);
    assert.equal((await logIn()).status, 403);
  });

  it('resend: a new letter by login or email; the old link stops working', async () => {
    await signUp();
    const oldLink = takeVerificationLink('ann@example.com');
    // Skip the one-minute cooldown.
    await User.updateOne({ email: 'ann@example.com' }, { $set: { emailVerifySentAt: new Date(Date.now() - 61_000) } });

    const res = await resend({ login: 'ANN@example.com' });
    assert.equal(res.status, 200);
    assert.equal(res.body.emailSent, false);
    const newLink = takeVerificationLink('ann@example.com');
    assert.notEqual(newLink, oldLink);

    assert.equal(await open(oldLink), `${env.clientOrigin}/login?verified=0&reason=invalid`);
    assert.equal(await open(newLink), `${env.clientOrigin}/login?verified=1`);
  });

  it('resend: at most once a minute (429)', async () => {
    await signUp();
    const res = await resend({ login: validUser.login });
    assert.equal(res.status, 429);
    assert.match(res.body.error, /60 seconds/);
  });

  it('resend: 404 unknown, 409 already confirmed, 400 empty', async () => {
    await registerUser(request, validUser);
    assert.equal((await resend({ login: 'nobody_here' })).status, 404);
    assert.equal((await resend({ login: validUser.login })).status, 409);
    const empty = await resend({});
    assert.equal(empty.status, 400);
    assert.ok(empty.body.details.login);
  });

  it('invitations sent before sign-up are linked only after confirmation', async () => {
    const owner = await registerUser(request);
    const calendar = await Calendar.findOne({ 'members.user': owner.user._id, isMain: true });
    const { body } = await request('POST', '/events', {
      token: owner.token,
      body: {
        calendar: String(calendar._id), category: 'reminder', name: 'Party', start: '2026-12-05T10:00:00Z',
      },
    });
    await request('POST', `/events/${body.event._id}/invitees`, { token: owner.token, body: { email: 'ann@example.com' } });

    await signUp();
    const unconfirmed = await request('GET', `/events/${body.event._id}`, { token: owner.token });
    assert.equal(unconfirmed.body.event.invitees[0].user, null);

    await open(takeVerificationLink('ann@example.com'));
    const confirmed = await request('GET', `/events/${body.event._id}`, { token: owner.token });
    assert.ok(confirmed.body.event.invitees[0].user);
  });

  it('EMAIL_VERIFICATION=off: sign-up returns a token right away', async () => {
    env.emailVerification = false;
    try {
      const res = await signUp();
      assert.equal(res.status, 201);
      assert.ok(res.body.token);
      assert.equal(res.body.verificationRequired, false);
      assert.equal(res.body.user.emailVerified, true);
      assert.equal(outbox.length, 0);
      assert.equal((await logIn()).status, 200);
    } finally {
      env.emailVerification = true;
    }
  });

  it('users created before confirmation existed are marked confirmed on start', async () => {
    const { markExistingUsersVerified } = await import('../src/services/authService.js');
    await User.collection.insertOne({
      email: 'old@example.com', login: 'old_user', passwordHash: 'x', name: 'Old',
    });
    await markExistingUsersVerified();
    assert.equal((await User.findOne({ email: 'old@example.com' })).emailVerified, true);
  });
});

describe('rate limit on /auth', () => {
  it('answers 429 { error } after the limit, GET /auth/me is not limited', async () => {
    const { user, token } = await registerUser(request);
    env.authRateLimit = 3;
    try {
      const attempt = () => request('POST', '/auth/login', { body: { login: 'nobody_here', password: 'wrong-password' } });
      for (let i = 0; i < 3; i += 1) assert.equal((await attempt()).status, 401);

      const blocked = await attempt();
      assert.equal(blocked.status, 429);
      assert.deepEqual(blocked.body, { error: 'Too many attempts, try again in a minute' });

      // Register and resend share the same counter.
      assert.equal((await request('POST', '/auth/register', { body: validUser })).status, 429);

      const me = await request('GET', '/auth/me', { token });
      assert.equal(me.status, 200);
      assert.equal(me.body.user._id, user._id);
    } finally {
      env.authRateLimit = 0;
    }
  });
});

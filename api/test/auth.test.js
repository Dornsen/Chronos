import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Calendar } from '../src/models/Calendar.js';
import { User } from '../src/models/User.js';
import { startTestServer, clearDb, makeRequest, registerUser } from './helpers.js';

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
  it('creates a user and returns a token without the password hash', async () => {
    const res = await request('POST', '/auth/register', { body: validUser });

    assert.equal(res.status, 201);
    assert.ok(res.body.token);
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
    await request('POST', '/auth/register', { body: validUser });
    const res = await request('POST', '/auth/login', {
      body: { login: '  ANN_lee ', password: validUser.password },
    });

    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.user.login, 'ann_lee');
    assert.equal(res.body.user.passwordHash, undefined);
  });

  it('accepts an email in the "login" field', async () => {
    await request('POST', '/auth/register', { body: validUser });
    const res = await request('POST', '/auth/login', {
      body: { login: 'ANN@EXAMPLE.COM', password: validUser.password },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, 'ann@example.com');
  });

  it('still accepts the old { email, password } body', async () => {
    await request('POST', '/auth/register', { body: validUser });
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
    await request('POST', '/auth/register', { body: validUser });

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
    assert.deepEqual(res.body, { status: 'ok' });
  });
});

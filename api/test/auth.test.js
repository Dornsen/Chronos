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
  password: 'password123',
  name: 'Ann',
};

describe('POST /auth/register', () => {
  it('creates a user and returns a token without the password hash', async () => {
    const res = await request('POST', '/auth/register', { body: validUser });

    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'ann@example.com'); // normalized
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

  const invalidCases = [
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
  it('returns a token for valid credentials (email case-insensitive)', async () => {
    await request('POST', '/auth/register', { body: validUser });
    const res = await request('POST', '/auth/login', {
      body: { email: 'ANN@EXAMPLE.COM', password: validUser.password },
    });

    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.user.passwordHash, undefined);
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
    const res = await request('POST', '/auth/login', { body: { email: 'a@b.com' } });
    assert.equal(res.status, 400);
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

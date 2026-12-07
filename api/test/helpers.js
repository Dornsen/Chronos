import { once } from 'node:events';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { resetHolidayState } from '../src/services/holidayService.js';
import { outbox } from '../src/services/mailer.js';

export { outbox };

/**
 * A fake Nager.Date: tests never call the real API.
 * - countries: what /AvailableCountries returns;
 * - holidays: "UA-2026" -> what /PublicHolidays/2026/UA returns (default []);
 * - down: answer 503 to everything;
 * - requests: paths asked so far.
 */
export const fakeNager = {
  countries: [],
  holidays: new Map(),
  down: false,
  requests: [],
  reset() {
    this.countries = ['UA', 'DE', 'PL', 'US', 'GB'];
    this.holidays = new Map();
    this.down = false;
    this.requests = [];
  },
};
fakeNager.reset();

function startFakeNager() {
  const server = http.createServer((req, res) => {
    fakeNager.requests.push(req.url);
    const send = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(data === undefined ? '' : JSON.stringify(data));
    };

    if (fakeNager.down) return send(503, { error: 'down' });
    if (req.url === '/AvailableCountries') {
      return send(200, fakeNager.countries.map((code) => ({ countryCode: code, name: code })));
    }
    const match = req.url.match(/^\/PublicHolidays\/(\d{4})\/([A-Z]{2})$/);
    if (match) return send(200, fakeNager.holidays.get(`${match[2]}-${match[1]}`) ?? []);
    return send(404, { error: 'not found' });
  });
  return server.listen(0, '127.0.0.1');
}

// Tests use the Mongo from docker-compose, but a separate database.
// Start it first: docker compose up -d mongo
const TEST_URI = process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/chronos_test';

/**
 * Connects to the test database and starts the app on a random free port.
 * Returns the base URL and a close() function for the after() hook.
 */
export async function startTestServer() {
  process.env.NODE_ENV = 'test';

  // Safety net: clearDb() wipes everything, so never point it at a real database.
  const dbName = new URL(TEST_URI).pathname.slice(1);
  if (!dbName.endsWith('_test')) {
    throw new Error(`Refusing to run tests against "${dbName}": the database name must end with "_test"`);
  }

  try {
    await mongoose.connect(TEST_URI, { serverSelectionTimeoutMS: 3000 });
  } catch (err) {
    throw new Error(`Cannot connect to ${TEST_URI}. Is Mongo running? (docker compose up -d mongo)\n${err.message}`);
  }

  // Build indexes (e.g. unique email) before the tests rely on them.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));

  const nager = startFakeNager();
  await once(nager, 'listening');
  env.nagerBaseUrl = `http://127.0.0.1:${nager.address().port}`;
  env.holidaysTimeoutMs = 1000;
  // Even if api/.env has real SMTP settings, tests never send letters: they land in `outbox`.
  env.smtp = {
    host: '', port: 587, secure: false, user: '', pass: '',
  };

  // Sign-up needs email confirmation in tests too (registerUser goes through it).
  env.emailVerification = true;
  // Tests sign up dozens of users from one IP; the limit has its own test.
  env.authRateLimit = 0;

  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  return {
    baseUrl,
    origin: `http://127.0.0.1:${server.address().port}`,
    async close() {
      for (const s of [server, nager]) {
        s.closeAllConnections();
        s.close();
      }
      await mongoose.disconnect();
    },
  };
}

export async function clearDb() {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
  fakeNager.reset();
  resetHolidayState();
  outbox.length = 0;
}

/**
 * Small fetch wrapper: request(baseUrl)('POST', '/auth/login', { body, token }).
 * Pass `raw` to send a body as-is (e.g. malformed JSON).
 * Resolves to { status, body }.
 */
export function makeRequest(baseUrl) {
  async function request(method, path, { body, token, raw } = {}) {
    const headers = {};
    if (body !== undefined || raw !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(baseUrl + path, {
      method,
      headers,
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });

    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }
  request.baseUrl = baseUrl;
  return request;
}

let userCounter = 0;

/**
 * Takes the confirmation letter sent to `email` out of the outbox (so tests that
 * count letters don't see it) and returns the link from it.
 */
export function takeVerificationLink(email) {
  const index = outbox.findIndex((l) => l.to === email && l.subject.startsWith('Confirm your email'));
  if (index === -1) throw new Error(`No confirmation letter for ${email}`);
  const [letter] = outbox.splice(index, 1);
  return letter.text.match(/https?:\/\/\S+\/api\/auth\/verify-email\?token=[0-9a-f]+/)[0];
}

/**
 * Opens a confirmation link like a browser would, without following the redirect
 * to the frontend. Resolves to the redirect target.
 */
export async function openVerificationLink(baseUrl, link) {
  const { search } = new URL(link);
  const res = await fetch(`${baseUrl}/auth/verify-email${search}`, { redirect: 'manual' });
  return res.headers.get('location');
}

/**
 * Registers a fresh user the way a person does: sign up, open the link from the
 * confirmation letter, log in. Returns { user, token, password }.
 */
export async function registerUser(request, overrides = {}) {
  userCounter += 1;
  const data = {
    email: `user${userCounter}@test.com`,
    login: `user_${userCounter}`,
    password: 'password123',
    name: `User ${userCounter}`,
    ...overrides,
  };
  const res = await request('POST', '/auth/register', { body: data });
  if (res.status !== 201) {
    throw new Error(`registerUser failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  if (res.body.token) return { ...res.body, password: data.password }; // confirmation is off

  const link = takeVerificationLink(res.body.user.email);
  await openVerificationLink(request.baseUrl, link);
  const login = await request('POST', '/auth/login', { body: { login: data.login, password: data.password } });
  if (login.status !== 200) {
    throw new Error(`registerUser login failed: ${login.status} ${JSON.stringify(login.body)}`);
  }
  return { ...login.body, password: data.password };
}

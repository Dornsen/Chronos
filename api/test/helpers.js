import { once } from 'node:events';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';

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

  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  return {
    baseUrl,
    async close() {
      server.closeAllConnections();
      server.close();
      await mongoose.disconnect();
    },
  };
}

export async function clearDb() {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
}

/**
 * Small fetch wrapper: request(baseUrl)('POST', '/auth/login', { body, token }).
 * Pass `raw` to send a body as-is (e.g. malformed JSON).
 * Resolves to { status, body }.
 */
export function makeRequest(baseUrl) {
  return async function request(method, path, { body, token, raw } = {}) {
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
  };
}

let userCounter = 0;

// Registers a fresh user and returns { user, token, password }.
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
  return { ...res.body, password: data.password };
}

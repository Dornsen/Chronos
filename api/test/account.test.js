import {
  describe, it, before, after, beforeEach,
} from 'node:test';
import assert from 'node:assert/strict';
import { Calendar } from '../src/models/Calendar.js';
import { Event } from '../src/models/Event.js';
import { MoodEntry } from '../src/models/MoodEntry.js';
import { Note } from '../src/models/Note.js';
import { User } from '../src/models/User.js';
import {
  startTestServer, clearDb, makeRequest, registerUser,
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

const changePassword = (token, body) => request('PATCH', '/users/me/password', { token, body });
const deleteMe = (token, body) => request('DELETE', '/users/me', { token, body });
const nextSecond = () => new Promise((resolve) => { setTimeout(resolve, 1100); });

describe('PATCH /users/me/password', () => {
  it('changes the password: old tokens stop working, the new one and the new password work', async () => {
    const { user, token: oldToken } = await registerUser(request);
    await nextSecond(); // tokens carry whole seconds: the old one must be from an earlier second

    const res = await changePassword(oldToken, { currentPassword: 'password123', newPassword: 'new-password-1' });
    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.user.passwordChangedAt, undefined);

    const old = await request('GET', '/auth/me', { token: oldToken });
    assert.equal(old.status, 401);
    assert.equal(old.body.error, 'Session expired, sign in again');
    assert.equal((await request('GET', '/auth/me', { token: res.body.token })).status, 200);

    const login = (password) => request('POST', '/auth/login', { body: { login: user.login, password } });
    assert.equal((await login('password123')).status, 401);
    assert.equal((await login('new-password-1')).status, 200);
  });

  const invalid = [
    ['a wrong current password', { currentPassword: 'wrong-one', newPassword: 'new-password-1' }, 'currentPassword'],
    ['no current password', { newPassword: 'new-password-1' }, 'currentPassword'],
    ['a short new password', { currentPassword: 'password123', newPassword: 'short' }, 'newPassword'],
    ['no new password', { currentPassword: 'password123' }, 'newPassword'],
    ['the same password', { currentPassword: 'password123', newPassword: 'password123' }, 'newPassword'],
  ];
  for (const [title, body, field] of invalid) {
    it(`rejects ${title} with 400`, async () => {
      const { token } = await registerUser(request);
      const res = await changePassword(token, body);
      assert.equal(res.status, 400);
      assert.ok(res.body.details[field], JSON.stringify(res.body));
      assert.equal((await request('GET', '/auth/me', { token })).status, 200); // still signed in
    });
  }
});

describe('DELETE /users/me', () => {
  it('needs the right password', async () => {
    const { token } = await registerUser(request);
    const res = await deleteMe(token, { password: 'wrong-one' });
    assert.equal(res.status, 400);
    assert.ok(res.body.details.password);
    assert.equal((await deleteMe(token, {})).status, 400);
    assert.equal(await User.countDocuments(), 1);
  });

  it('removes the user and everything that is theirs, keeps what belongs to others', async () => {
    const ann = await registerUser(request, { name: 'Ann' });
    const bob = await registerUser(request, { name: 'Bob' });

    // Ann's shared calendar (Bob is an editor) and Bob's calendar where Ann is an editor.
    const annTeam = await Calendar.create({
      name: 'Ann team',
      members: [{ user: ann.user._id, role: 'owner' }, { user: bob.user._id, role: 'editor' }],
    });
    const bobTeam = await Calendar.create({
      name: 'Bob team',
      members: [{ user: bob.user._id, role: 'owner' }, { user: ann.user._id, role: 'editor' }],
    });
    const event = (token, calendar, name) => request('POST', '/events', {
      token,
      body: {
        calendar: String(calendar._id), category: 'reminder', name, start: '2026-12-05T10:00:00Z',
      },
    });
    const inAnnTeam = (await event(bob.token, annTeam, 'Bob in Ann team')).body.event;
    const byAnnInBobTeam = (await event(ann.token, bobTeam, 'Ann in Bob team')).body.event;
    const bobsOwn = (await event(bob.token, bobTeam, 'Bob own')).body.event;

    // Bob invites Ann to his event; both write notes; Ann logs her mood.
    await request('POST', `/events/${bobsOwn._id}/invitees`, { token: bob.token, body: { email: ann.user.email } });
    await request('POST', '/notes', { token: bob.token, body: { target: 'event', event: inAnnTeam._id, text: 'Bob note in Ann team' } });
    await request('POST', '/notes', { token: bob.token, body: { target: 'calendar', calendar: String(bobTeam._id), text: 'Bob note' } });
    await request('POST', '/notes', { token: ann.token, body: { target: 'calendar', calendar: String(bobTeam._id), text: 'Ann note' } });
    await request('POST', '/notes', { token: ann.token, body: { target: 'day', date: '2026-12-01', text: 'Ann day' } });
    await request('PUT', '/mood/2026-12-01', { token: ann.token, body: { level: 4 } });

    assert.equal((await deleteMe(ann.token, { password: 'password123' })).status, 204);

    assert.equal(await User.exists({ _id: ann.user._id }), null);
    // Calendars Ann owned (main, holidays, shared) are gone with their events and notes.
    assert.equal(await Calendar.countDocuments({ 'members.user': ann.user._id }), 0);
    assert.equal(await Calendar.exists({ _id: annTeam._id }), null);
    assert.equal(await Event.exists({ _id: inAnnTeam._id }), null);
    // Bob's calendar stays, without Ann; the event Ann created there stays, without a creator.
    const bobCalendar = await Calendar.findById(bobTeam._id);
    assert.deepEqual(bobCalendar.members.map((m) => String(m.user)), [bob.user._id]);
    const kept = await request('GET', `/events/${byAnnInBobTeam._id}`, { token: bob.token });
    assert.equal(kept.status, 200);
    assert.equal(kept.body.event.creator, null);
    // The invitation to Ann is withdrawn.
    assert.deepEqual((await Event.findById(bobsOwn._id)).invitees, []);
    // Mood and Ann's notes are gone; Bob keeps only his note in his own calendar.
    assert.equal(await MoodEntry.countDocuments(), 0);
    assert.deepEqual((await Note.find()).map((n) => n.text), ['Bob note']);

    // The token no longer works, the email can be used again.
    assert.equal((await request('GET', '/auth/me', { token: ann.token })).status, 401);
    await registerUser(request, { email: ann.user.email, login: 'ann_again' });
  });
});

describe('GET /health', () => {
  it('reports the database', async () => {
    const res = await request('GET', '/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { status: 'ok', db: 'up' });
  });
});

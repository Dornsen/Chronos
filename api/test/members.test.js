import {
  describe, it, before, after, beforeEach,
} from 'node:test';
import assert from 'node:assert/strict';
import { Event } from '../src/models/Event.js';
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

// Owner with a fresh shareable calendar, plus two other registered users.
async function setup() {
  const owner = await registerUser(request);
  const ann = await registerUser(request);
  const bob = await registerUser(request);
  const res = await request('POST', '/calendars', { token: owner.token, body: { name: 'Team', color: '#123456' } });
  return {
    id: res.body.calendar._id, owner, ann, bob,
  };
}

const add = (id, token, body) => request('POST', `/calendars/${id}/members`, { token, body });
const setRole = (id, userId, token, role) => request('PATCH', `/calendars/${id}/members/${userId}`, { token, body: { role } });
const remove = (id, userId, token) => request('DELETE', `/calendars/${id}/members/${userId}`, { token });
const memberOf = (calendar, userId) => calendar.members.find((m) => m.user._id === userId);

const meeting = (calendar) => ({
  calendar, category: 'arrangement', name: 'Sync', start: '2026-12-05T10:00:00Z',
});

describe('POST /calendars/:id/members', () => {
  it('owner adds a user by email (case-insensitive) with a role', async () => {
    const { id, owner, ann } = await setup();
    const res = await add(id, owner.token, { email: `  ${ann.user.email.toUpperCase()} `, role: 'editor' });

    assert.equal(res.status, 201);
    const member = memberOf(res.body.calendar, ann.user._id);
    assert.equal(member.role, 'editor');
    assert.equal(member.user.login, ann.user.login);
  });

  it('defaults the role to viewer', async () => {
    const { id, owner, ann } = await setup();
    const res = await add(id, owner.token, { email: ann.user.email });

    assert.equal(memberOf(res.body.calendar, ann.user._id).role, 'viewer');
  });

  it('the new member sees the calendar with their role, and an editor can add events', async () => {
    const { id, owner, ann } = await setup();
    await add(id, owner.token, { email: ann.user.email, role: 'editor' });

    const list = await request('GET', '/calendars', { token: ann.token });
    const shared = list.body.calendars.find((c) => c._id === id);
    assert.equal(shared.role, 'editor');
    assert.equal(shared.owner, owner.user._id);

    const created = await request('POST', '/events', { token: ann.token, body: meeting(id) });
    assert.equal(created.status, 201);
  });

  it('only the owner can add: editor gets 403, outsider 404', async () => {
    const {
      id, owner, ann, bob,
    } = await setup();
    await add(id, owner.token, { email: ann.user.email, role: 'editor' });

    assert.equal((await add(id, ann.token, { email: bob.user.email })).status, 403);
    assert.equal((await add(id, bob.token, { email: ann.user.email })).status, 404);
  });

  it('returns 404 with details.email for an unknown email', async () => {
    const { id, owner } = await setup();
    const res = await add(id, owner.token, { email: 'nobody@example.com' });

    assert.equal(res.status, 404);
    assert.ok(res.body.details.email);
  });

  it('returns 409 when the user is already a member (or is the owner)', async () => {
    const { id, owner, ann } = await setup();
    await add(id, owner.token, { email: ann.user.email });

    const again = await add(id, owner.token, { email: ann.user.email, role: 'editor' });
    const self = await add(id, owner.token, { email: owner.user.email });

    assert.equal(again.status, 409);
    assert.ok(again.body.details.email);
    assert.equal(self.status, 409);
  });

  it('adding the same user twice in parallel adds them once', async () => {
    const { id, owner, ann } = await setup();
    const results = await Promise.all([
      add(id, owner.token, { email: ann.user.email }),
      add(id, owner.token, { email: ann.user.email }),
    ]);

    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    const { calendar } = (await request('GET', `/calendars/${id}`, { token: owner.token })).body;
    assert.equal(calendar.members.length, 2);
  });

  it('cannot share the main or the holidays calendar', async () => {
    const { owner, ann } = await setup();
    const { calendars } = (await request('GET', '/calendars', { token: owner.token })).body;

    for (const c of calendars.filter((x) => x.isMain || x.isHolidays)) {
      assert.equal((await add(c._id, owner.token, { email: ann.user.email })).status, 403);
    }
  });

  const invalid = [
    ['missing email', { email: undefined }, 'email'],
    ['invalid email', { email: 'not-an-email' }, 'email'],
    ['non-string email', { email: 42 }, 'email'],
    ['role owner', { role: 'owner' }, 'role'],
    ['unknown role', { role: 'admin' }, 'role'],
  ];
  for (const [title, body, field] of invalid) {
    it(`returns 400 for ${title}`, async () => {
      const { id, owner, ann } = await setup();
      const res = await add(id, owner.token, { email: ann.user.email, ...body });

      assert.equal(res.status, 400);
      assert.ok(res.body.details[field]);
    });
  }
});

describe('PATCH /calendars/:id/members/:userId', () => {
  it('owner changes a viewer to editor, and the new rights apply at once', async () => {
    const { id, owner, ann } = await setup();
    await add(id, owner.token, { email: ann.user.email });
    assert.equal((await request('POST', '/events', { token: ann.token, body: meeting(id) })).status, 403);

    const res = await setRole(id, ann.user._id, owner.token, 'editor');
    assert.equal(res.status, 200);
    assert.equal(memberOf(res.body.calendar, ann.user._id).role, 'editor');
    assert.equal((await request('POST', '/events', { token: ann.token, body: meeting(id) })).status, 201);
  });

  it('only the owner can change roles', async () => {
    const {
      id, owner, ann, bob,
    } = await setup();
    await add(id, owner.token, { email: ann.user.email, role: 'editor' });
    await add(id, owner.token, { email: bob.user.email });

    assert.equal((await setRole(id, bob.user._id, ann.token, 'editor')).status, 403);
    assert.equal((await setRole(id, ann.user._id, ann.token, 'viewer')).status, 403); // not even own role
  });

  it('the owner role cannot be changed', async () => {
    const { id, owner } = await setup();

    assert.equal((await setRole(id, owner.user._id, owner.token, 'viewer')).status, 403);
    assert.equal((await setRole(id, 'me', owner.token, 'viewer')).status, 403);
  });

  it('returns 404 for a non-member, 400 for a bad id or role', async () => {
    const { id, owner, ann } = await setup();

    assert.equal((await setRole(id, ann.user._id, owner.token, 'editor')).status, 404);
    assert.equal((await setRole(id, 'not-an-id', owner.token, 'editor')).status, 400);

    await add(id, owner.token, { email: ann.user.email });
    const badRole = await setRole(id, ann.user._id, owner.token, 'owner');
    assert.equal(badRole.status, 400);
    assert.ok(badRole.body.details.role);
  });
});

describe('DELETE /calendars/:id/members/:userId', () => {
  it('owner removes a member: they lose access, their events stay', async () => {
    const { id, owner, ann } = await setup();
    await add(id, owner.token, { email: ann.user.email, role: 'editor' });
    await request('PATCH', `/calendars/${id}/me`, { token: ann.token, body: { eventColor: '#ff0000' } });
    const { event } = (await request('POST', '/events', { token: ann.token, body: meeting(id) })).body;

    const res = await remove(id, ann.user._id, owner.token);
    assert.equal(res.status, 200);
    assert.equal(memberOf(res.body.calendar, ann.user._id), undefined);

    assert.equal((await request('GET', `/calendars/${id}`, { token: ann.token })).status, 404);
    assert.equal((await request('GET', `/events/${event._id}`, { token: ann.token })).status, 404);

    // The event is still there; with its creator gone it takes the calendar color.
    const kept = await request('GET', `/events/${event._id}`, { token: owner.token });
    assert.equal(kept.status, 200);
    assert.equal(kept.body.event.color, '#123456');
    assert.equal(await Event.countDocuments({ calendar: id }), 1);
  });

  it('only the owner can remove others', async () => {
    const {
      id, owner, ann, bob,
    } = await setup();
    await add(id, owner.token, { email: ann.user.email, role: 'editor' });
    await add(id, owner.token, { email: bob.user.email });

    assert.equal((await remove(id, bob.user._id, ann.token)).status, 403);
    assert.equal((await remove(id, owner.user._id, ann.token)).status, 403);
  });

  it('returns 404 when removing a non-member', async () => {
    const { id, owner, ann } = await setup();
    assert.equal((await remove(id, ann.user._id, owner.token)).status, 404);
  });

  it('a member leaves with "me" or their own id (204)', async () => {
    const {
      id, owner, ann, bob,
    } = await setup();
    await add(id, owner.token, { email: ann.user.email });
    await add(id, owner.token, { email: bob.user.email, role: 'editor' });

    assert.equal((await remove(id, 'me', ann.token)).status, 204);
    assert.equal((await remove(id, bob.user._id, bob.token)).status, 204);

    const { calendar } = (await request('GET', `/calendars/${id}`, { token: owner.token })).body;
    assert.equal(calendar.members.length, 1);
    assert.equal((await request('GET', `/calendars/${id}`, { token: ann.token })).status, 404);
  });

  it('the owner cannot leave; an outsider gets 404', async () => {
    const { id, owner, bob } = await setup();

    assert.equal((await remove(id, 'me', owner.token)).status, 403);
    assert.equal((await remove(id, 'me', bob.token)).status, 404);
  });
});

import {
  describe, it, before, after, beforeEach,
} from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Calendar } from '../src/models/Calendar.js';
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

// Sharing has no API yet (stage 4), so shared calendars are created directly in the DB.
async function setupShared() {
  const owner = await registerUser(request);
  const editor = await registerUser(request);
  const viewer = await registerUser(request);
  const outsider = await registerUser(request);

  const calendar = await Calendar.create({
    name: 'Team',
    members: [
      { user: owner.user._id, role: 'owner' },
      { user: editor.user._id, role: 'editor' },
      { user: viewer.user._id, role: 'viewer' },
    ],
  });

  return {
    id: String(calendar._id), owner, editor, viewer, outsider,
  };
}

async function myCalendars(token) {
  const res = await request('GET', '/calendars', { token });
  return res.body.calendars;
}

function addEvent(calendarId, creatorId) {
  return Event.create({
    calendar: calendarId,
    creator: creatorId,
    category: 'task',
    name: 'Something',
    start: new Date('2026-12-01T10:00:00Z'),
  });
}

describe('GET /calendars', () => {
  it('returns main first, then holidays, with my role and settings', async () => {
    const { token, user } = await registerUser(request);
    const res = await request('GET', '/calendars', { token });

    assert.equal(res.status, 200);
    const [main, holidays] = res.body.calendars;
    assert.equal(res.body.calendars.length, 2);
    assert.equal(main.isMain, true);
    assert.equal(holidays.isHolidays, true);
    assert.equal(main.role, 'owner');
    assert.equal(main.hidden, false);
    assert.equal(main.eventColor, null);
    assert.equal(main.owner, user._id);
    // members are populated with public user fields only
    assert.equal(main.members[0].user.name, user.name);
    assert.equal(main.members[0].user.email, user.email);
    assert.equal(main.members[0].user.passwordHash, undefined);
  });

  it('includes calendars shared with me and not other people\'s calendars', async () => {
    const { owner, viewer, outsider } = await setupShared();

    assert.ok((await myCalendars(viewer.token)).some((c) => c.name === 'Team'));
    assert.equal((await myCalendars(viewer.token)).find((c) => c.name === 'Team').role, 'viewer');
    assert.ok(!(await myCalendars(outsider.token)).some((c) => c.name === 'Team'));
    assert.equal((await myCalendars(owner.token)).length, 3);
  });

  it('keeps hidden calendars in the list with hidden: true', async () => {
    const { id, viewer } = await setupShared();
    await request('PATCH', `/calendars/${id}/me`, { token: viewer.token, body: { hidden: true } });

    const team = (await myCalendars(viewer.token)).find((c) => c._id === id);
    assert.equal(team.hidden, true);
  });

  it('does not show other members\' hidden flag', async () => {
    const { id, owner, viewer } = await setupShared();
    await request('PATCH', `/calendars/${id}/me`, { token: viewer.token, body: { hidden: true } });

    const team = (await myCalendars(owner.token)).find((c) => c._id === id);
    for (const m of team.members) assert.equal(m.hidden, undefined);
  });

  it('requires a token', async () => {
    const res = await request('GET', '/calendars');
    assert.equal(res.status, 401);
  });
});

describe('POST /calendars', () => {
  it('creates a calendar owned by me', async () => {
    const { token } = await registerUser(request);
    const res = await request('POST', '/calendars', {
      token,
      body: { name: 'Sport', description: 'Gym', color: '#22c55e' },
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.calendar.name, 'Sport');
    assert.equal(res.body.calendar.color, '#22c55e');
    assert.equal(res.body.calendar.role, 'owner');
    assert.equal(res.body.calendar.isMain, false);
  });

  it('uses the default color when none is given', async () => {
    const { token } = await registerUser(request);
    const res = await request('POST', '/calendars', { token, body: { name: 'Sport' } });
    assert.equal(res.body.calendar.color, '#3b82f6');
  });

  it('ignores fields the client must not set (isMain, isHolidays, members)', async () => {
    const { token } = await registerUser(request);
    const other = await registerUser(request);
    const res = await request('POST', '/calendars', {
      token,
      body: {
        name: 'Sneaky',
        isMain: true,
        isHolidays: true,
        members: [{ user: other.user._id, role: 'owner' }],
      },
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.calendar.isMain, false);
    assert.equal(res.body.calendar.isHolidays, false);
    assert.equal(res.body.calendar.members.length, 1);
  });

  it('validates name and color', async () => {
    const { token } = await registerUser(request);

    const noName = await request('POST', '/calendars', { token, body: {} });
    assert.equal(noName.status, 400);
    assert.ok(noName.body.details.name);

    const badColor = await request('POST', '/calendars', { token, body: { name: 'X', color: 'red' } });
    assert.equal(badColor.status, 400);
    assert.ok(badColor.body.details.color);
  });
});

describe('GET /calendars/:id', () => {
  it('returns the calendar to any member', async () => {
    const { id, viewer } = await setupShared();
    const res = await request('GET', `/calendars/${id}`, { token: viewer.token });

    assert.equal(res.status, 200);
    assert.equal(res.body.calendar.name, 'Team');
    assert.equal(res.body.calendar.role, 'viewer');
    assert.equal(res.body.calendar.members.length, 3);
  });

  it('returns 404 to a non-member and for a missing calendar', async () => {
    const { id, outsider } = await setupShared();
    const missing = String(new mongoose.Types.ObjectId());

    assert.equal((await request('GET', `/calendars/${id}`, { token: outsider.token })).status, 404);
    assert.equal((await request('GET', `/calendars/${missing}`, { token: outsider.token })).status, 404);
  });

  it('returns 400 for an invalid id', async () => {
    const { token } = await registerUser(request);
    const res = await request('GET', '/calendars/abc', { token });
    assert.equal(res.status, 400);
  });
});

describe('PATCH /calendars/:id', () => {
  it('lets the owner change name, description and color', async () => {
    const { id, owner } = await setupShared();
    const res = await request('PATCH', `/calendars/${id}`, {
      token: owner.token,
      body: { name: 'Team 2', description: 'New', color: '#000000' },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.calendar.name, 'Team 2');
    assert.equal(res.body.calendar.description, 'New');
    assert.equal(res.body.calendar.color, '#000000');
  });

  it('forbids editor and viewer, hides the calendar from outsiders', async () => {
    const {
      id, editor, viewer, outsider,
    } = await setupShared();
    const body = { name: 'Nope' };

    assert.equal((await request('PATCH', `/calendars/${id}`, { token: editor.token, body })).status, 403);
    assert.equal((await request('PATCH', `/calendars/${id}`, { token: viewer.token, body })).status, 403);
    assert.equal((await request('PATCH', `/calendars/${id}`, { token: outsider.token, body })).status, 404);
    assert.equal((await Calendar.findById(id)).name, 'Team');
  });

  it('ignores isMain and members', async () => {
    const { id, owner, outsider } = await setupShared();
    await request('PATCH', `/calendars/${id}`, {
      token: owner.token,
      body: { name: 'X', isMain: true, members: [{ user: outsider.user._id, role: 'owner' }] },
    });

    const calendar = await Calendar.findById(id);
    assert.equal(calendar.isMain, false);
    assert.equal(calendar.members.length, 3);
  });

  it('returns 400 when there is nothing to update or a value is invalid', async () => {
    const { id, owner } = await setupShared();

    assert.equal((await request('PATCH', `/calendars/${id}`, { token: owner.token, body: {} })).status, 400);
    assert.equal((await request('PATCH', `/calendars/${id}`, { token: owner.token })).status, 400);

    const emptyName = await request('PATCH', `/calendars/${id}`, { token: owner.token, body: { name: '  ' } });
    assert.equal(emptyName.status, 400);
    assert.ok(emptyName.body.details.name);
  });

  it('holidays calendar: color can change, name and description cannot', async () => {
    const { token } = await registerUser(request);
    const holidays = (await myCalendars(token)).find((c) => c.isHolidays);
    const url = `/calendars/${holidays._id}`;

    assert.equal((await request('PATCH', url, { token, body: { name: 'Mine' } })).status, 403);
    assert.equal((await request('PATCH', url, { token, body: { description: 'x' } })).status, 403);

    const res = await request('PATCH', url, { token, body: { color: '#111111' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.calendar.color, '#111111');
  });

  it('main calendar can be renamed', async () => {
    const { token } = await registerUser(request);
    const main = (await myCalendars(token)).find((c) => c.isMain);
    const res = await request('PATCH', `/calendars/${main._id}`, { token, body: { name: 'Personal' } });

    assert.equal(res.status, 200);
    assert.equal(res.body.calendar.name, 'Personal');
  });
});

describe('PATCH /calendars/:id/me', () => {
  it('lets any member hide the calendar and pick an event color for themselves', async () => {
    const { id, owner, viewer } = await setupShared();
    const res = await request('PATCH', `/calendars/${id}/me`, {
      token: viewer.token,
      body: { hidden: true, eventColor: '#ff0000' },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.calendar.hidden, true);
    assert.equal(res.body.calendar.eventColor, '#ff0000');

    // the owner's own settings did not change
    const forOwner = (await myCalendars(owner.token)).find((c) => c._id === id);
    assert.equal(forOwner.hidden, false);
    assert.equal(forOwner.eventColor, null);
    // but everyone sees the viewer's event color (to paint their events)
    const viewerMember = forOwner.members.find((m) => m.user._id === viewer.user._id);
    assert.equal(viewerMember.eventColor, '#ff0000');
  });

  it('resets the event color with null', async () => {
    const { id, viewer } = await setupShared();
    await request('PATCH', `/calendars/${id}/me`, { token: viewer.token, body: { eventColor: '#ff0000' } });
    const res = await request('PATCH', `/calendars/${id}/me`, { token: viewer.token, body: { eventColor: null } });

    assert.equal(res.status, 200);
    assert.equal(res.body.calendar.eventColor, null);
  });

  it('forbids hiding the main calendar', async () => {
    const { token } = await registerUser(request);
    const main = (await myCalendars(token)).find((c) => c.isMain);

    const res = await request('PATCH', `/calendars/${main._id}/me`, { token, body: { hidden: true } });
    assert.equal(res.status, 403);

    const ok = await request('PATCH', `/calendars/${main._id}/me`, { token, body: { eventColor: '#123456' } });
    assert.equal(ok.status, 200);
  });

  it('allows hiding the holidays calendar', async () => {
    const { token } = await registerUser(request);
    const holidays = (await myCalendars(token)).find((c) => c.isHolidays);

    const res = await request('PATCH', `/calendars/${holidays._id}/me`, { token, body: { hidden: true } });
    assert.equal(res.status, 200);
    assert.equal(res.body.calendar.hidden, true);
  });

  it('validates values', async () => {
    const { id, viewer } = await setupShared();
    const url = `/calendars/${id}/me`;

    const badHidden = await request('PATCH', url, { token: viewer.token, body: { hidden: 'yes' } });
    assert.equal(badHidden.status, 400);
    assert.ok(badHidden.body.details.hidden);

    const badColor = await request('PATCH', url, { token: viewer.token, body: { eventColor: 'blue' } });
    assert.equal(badColor.status, 400);
    assert.ok(badColor.body.details.eventColor);

    const nothing = await request('PATCH', url, { token: viewer.token, body: { name: 'x' } });
    assert.equal(nothing.status, 400);
  });

  it('returns 404 to a non-member', async () => {
    const { id, outsider } = await setupShared();
    const res = await request('PATCH', `/calendars/${id}/me`, { token: outsider.token, body: { hidden: true } });
    assert.equal(res.status, 404);
  });
});

describe('DELETE /calendars/:id', () => {
  it('deletes the calendar and only its events', async () => {
    const { id, owner } = await setupShared();
    const main = (await myCalendars(owner.token)).find((c) => c.isMain);
    await addEvent(id, owner.user._id);
    await addEvent(id, owner.user._id);
    await addEvent(main._id, owner.user._id);

    const res = await request('DELETE', `/calendars/${id}`, { token: owner.token });

    assert.equal(res.status, 204);
    assert.equal(await Calendar.findById(id), null);
    assert.equal(await Event.countDocuments({ calendar: id }), 0);
    assert.equal(await Event.countDocuments({ calendar: main._id }), 1);
  });

  it('forbids editor and viewer, 404 for outsiders', async () => {
    const {
      id, editor, viewer, outsider,
    } = await setupShared();

    assert.equal((await request('DELETE', `/calendars/${id}`, { token: editor.token })).status, 403);
    assert.equal((await request('DELETE', `/calendars/${id}`, { token: viewer.token })).status, 403);
    assert.equal((await request('DELETE', `/calendars/${id}`, { token: outsider.token })).status, 404);
    assert.ok(await Calendar.findById(id));
  });

  it('forbids deleting the main and holidays calendars', async () => {
    const { token } = await registerUser(request);
    const calendars = await myCalendars(token);

    for (const c of calendars) {
      const res = await request('DELETE', `/calendars/${c._id}`, { token });
      assert.equal(res.status, 403);
    }
    assert.equal((await myCalendars(token)).length, 2);
  });

  it('returns 404 when deleting twice', async () => {
    const { id, owner } = await setupShared();
    await request('DELETE', `/calendars/${id}`, { token: owner.token });
    const res = await request('DELETE', `/calendars/${id}`, { token: owner.token });
    assert.equal(res.status, 404);
  });
});

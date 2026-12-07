import {
  describe, it, before, after, beforeEach,
} from 'node:test';
import assert from 'node:assert/strict';
import { Calendar } from '../src/models/Calendar.js';
import { Event } from '../src/models/Event.js';
import { formatTimeLeft } from '../src/services/emails.js';
import { sendDueReminders } from '../src/services/reminderService.js';
import {
  startTestServer, clearDb, makeRequest, registerUser, outbox,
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

const START = '2026-12-05T10:00:00Z';
const at = (iso) => new Date(iso);
const recipients = () => outbox.map((l) => l.to).sort();

// A shared calendar: owner (creates events), editor, viewer; plus an outsider.
async function setup() {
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
  const create = (body = {}) => request('POST', '/events', {
    token: owner.token,
    body: {
      calendar: String(calendar._id), category: 'arrangement', name: 'Standup', start: START, ...body,
    },
  });
  return {
    owner, editor, viewer, outsider, calendar, create,
  };
}

describe('reminderMinutes on events', () => {
  it('is saved and returned; internal fields are not in the response', async () => {
    const { create } = await setup();
    const res = await create({ reminderMinutes: 30 });

    assert.equal(res.status, 201);
    assert.equal(res.body.event.reminderMinutes, 30);
    assert.equal('remindAt' in res.body.event, false);
    assert.equal('reminderSent' in res.body.event, false);

    const stored = await Event.findById(res.body.event._id);
    assert.equal(stored.remindAt.toISOString(), '2026-12-05T09:30:00.000Z');
    assert.equal(stored.reminderSent, false);
  });

  it('defaults to null (no reminder)', async () => {
    const { create } = await setup();
    const res = await create();
    assert.equal(res.body.event.reminderMinutes, null);
    assert.equal((await Event.findById(res.body.event._id)).remindAt, null);
  });

  for (const bad of [7, '30', -10, 30.5, true, {}]) {
    it(`rejects ${JSON.stringify(bad)} with 400`, async () => {
      const { create } = await setup();
      const res = await create({ reminderMinutes: bad });
      assert.equal(res.status, 400);
      assert.match(res.body.details.reminderMinutes, /one of: 0, 5, 10/);
    });
  }

  it('can be changed and turned off by an editor', async () => {
    const { create, editor } = await setup();
    const { body } = await create({ reminderMinutes: 30 });

    let res = await request('PATCH', `/events/${body.event._id}`, { token: editor.token, body: { reminderMinutes: 1440 } });
    assert.equal(res.status, 200);
    assert.equal(res.body.event.reminderMinutes, 1440);
    assert.equal((await Event.findById(body.event._id)).remindAt.toISOString(), '2026-12-04T10:00:00.000Z');

    res = await request('PATCH', `/events/${body.event._id}`, { token: editor.token, body: { reminderMinutes: null } });
    assert.equal(res.body.event.reminderMinutes, null);
    assert.equal((await Event.findById(body.event._id)).remindAt, null);
  });

  it('a viewer cannot change it (403)', async () => {
    const { create, viewer } = await setup();
    const { body } = await create();
    const res = await request('PATCH', `/events/${body.event._id}`, { token: viewer.token, body: { reminderMinutes: 10 } });
    assert.equal(res.status, 403);
  });
});

describe('sendDueReminders', () => {
  it('sends nothing before remindAt, then one letter to each member', async () => {
    const {
      create, owner, editor, viewer,
    } = await setup();
    await create({ reminderMinutes: 30, location: 'Room 5' });

    assert.equal(await sendDueReminders(at('2026-12-05T09:29:00Z')), 0);
    assert.equal(outbox.length, 0);

    assert.equal(await sendDueReminders(at('2026-12-05T09:30:00Z')), 1);
    assert.deepEqual(recipients(), [owner.user.email, editor.user.email, viewer.user.email].sort());

    const letter = outbox[0];
    assert.equal(letter.subject, 'Reminder: Standup in 30 minutes');
    assert.match(letter.text, /"Standup" starts in 30 minutes\./);
    assert.match(letter.text, /Where: Room 5/);
    assert.match(letter.text, /Calendar: Team/);
  });

  it('sends a reminder only once', async () => {
    await (await setup()).create({ reminderMinutes: 10 });
    await sendDueReminders(at('2026-12-05T09:50:00Z'));
    const sent = outbox.length;

    assert.equal(await sendDueReminders(at('2026-12-05T09:51:00Z')), 0);
    assert.equal(outbox.length, sent);
  });

  it('adds invitees who accepted, but not pending or declined ones', async () => {
    const { create, owner, outsider } = await setup();
    const pending = await registerUser(request);
    const declined = await registerUser(request);
    const { body } = await create({ reminderMinutes: 0 });
    const id = body.event._id;

    for (const u of [outsider, pending, declined]) {
      await request('POST', `/events/${id}/invitees`, { token: owner.token, body: { email: u.user.email } });
    }
    await request('PATCH', `/events/${id}/invitation`, { token: outsider.token, body: { status: 'accepted' } });
    await request('PATCH', `/events/${id}/invitation`, { token: declined.token, body: { status: 'declined' } });
    outbox.length = 0;

    await sendDueReminders(at(START));
    const to = recipients();
    assert.ok(to.includes(outsider.user.email));
    assert.ok(!to.includes(pending.user.email));
    assert.ok(!to.includes(declined.user.email));
    assert.equal(to.length, 4); // 3 members + 1 accepted
    assert.equal(outbox[0].subject, 'Reminder: Standup now');
  });

  it('a moved event reminds again at its new time', async () => {
    const { create, owner } = await setup();
    const { body } = await create({ reminderMinutes: 30 });
    await sendDueReminders(at('2026-12-05T09:30:00Z'));

    await request('PATCH', `/events/${body.event._id}`, { token: owner.token, body: { start: '2026-12-06T10:00:00Z' } });
    outbox.length = 0;

    assert.equal(await sendDueReminders(at('2026-12-05T09:40:00Z')), 0);
    assert.equal(await sendDueReminders(at('2026-12-06T09:30:00Z')), 1);
    assert.equal(outbox.length, 3);
  });

  it('editing other fields does not send the reminder again', async () => {
    const { create, owner } = await setup();
    const { body } = await create({ reminderMinutes: 30 });
    await sendDueReminders(at('2026-12-05T09:30:00Z'));

    await request('PATCH', `/events/${body.event._id}`, { token: owner.token, body: { name: 'Standup 2' } });
    outbox.length = 0;
    assert.equal(await sendDueReminders(at('2026-12-05T09:35:00Z')), 0);
  });

  it('a late reminder is sent while the event has not started, dropped after', async () => {
    const { create } = await setup();
    await create({ reminderMinutes: 60, name: 'A' });
    await create({ reminderMinutes: 60, name: 'B', start: '2026-12-05T12:00:00Z' });

    // The server was down from 09:00: at 11:50 A started long ago, B is due.
    assert.equal(await sendDueReminders(at('2026-12-05T11:50:00Z')), 1);
    assert.ok(outbox.every((l) => l.subject === 'Reminder: B in 10 minutes'));
  });

  it('an event created after its reminder time still reminds before it starts', async () => {
    const { create } = await setup();
    await create({ reminderMinutes: 1440 }); // remindAt is a day before start
    assert.equal(await sendDueReminders(at('2026-12-05T08:15:00Z')), 1);
    assert.equal(outbox[0].subject, 'Reminder: Standup in 1 h 45 min');
  });

  it('a member who left the calendar gets nothing', async () => {
    const {
      create, viewer, owner, editor,
    } = await setup();
    await create({ reminderMinutes: 5 });
    await request('DELETE', `/calendars/${(await Calendar.findOne({ name: 'Team' }))._id}/members/me`, { token: viewer.token });

    await sendDueReminders(at('2026-12-05T09:55:00Z'));
    assert.deepEqual(recipients(), [owner.user.email, editor.user.email].sort());
  });

  it('events without a reminder and deleted events send nothing', async () => {
    const { create, owner } = await setup();
    await create();
    const { body } = await create({ reminderMinutes: 0 });
    await request('DELETE', `/events/${body.event._id}`, { token: owner.token });

    assert.equal(await sendDueReminders(at(START)), 0);
    assert.equal(outbox.length, 0);
  });

  it('all-day events and tasks get their own wording', async () => {
    const { create } = await setup();
    await create({
      allDay: true, start: '2026-12-05', reminderMinutes: 60, name: 'Trip',
    });
    await create({
      category: 'task', start: '2026-12-05T18:00:00Z', reminderMinutes: 120, name: 'Report',
    });

    await sendDueReminders(at('2026-12-04T23:00:00Z'));
    assert.equal(outbox[0].subject, 'Reminder: Trip');
    assert.match(outbox[0].text, /"Trip" is on Saturday,? 5 December 2026 \(all day\)\./);

    outbox.length = 0;
    await sendDueReminders(at('2026-12-05T16:00:00Z'));
    assert.match(outbox[0].text, /"Report" is due in 2 hours\./);
  });

  it('escapes user text in the HTML letter', async () => {
    await (await setup()).create({ reminderMinutes: 0, name: '<img src=x>' });
    await sendDueReminders(at(START));
    assert.ok(outbox[0].html.includes('&lt;img src=x&gt;'));
    assert.ok(!outbox[0].html.includes('<img src=x>'));
  });
});

describe('formatTimeLeft', () => {
  it('formats minutes, hours and days', () => {
    const min = 60_000;
    assert.equal(formatTimeLeft(0), 'now');
    assert.equal(formatTimeLeft(-5 * min), 'now');
    assert.equal(formatTimeLeft(1 * min), 'in 1 minute');
    assert.equal(formatTimeLeft(30 * min), 'in 30 minutes');
    assert.equal(formatTimeLeft(60 * min), 'in 1 hour');
    assert.equal(formatTimeLeft(120 * min), 'in 2 hours');
    assert.equal(formatTimeLeft(90 * min), 'in 1 h 30 min');
    assert.equal(formatTimeLeft(1440 * min), 'in 1 day');
  });
});

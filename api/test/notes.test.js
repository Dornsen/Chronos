import {
  describe, it, before, after, beforeEach,
} from 'node:test';
import assert from 'node:assert/strict';
import { Calendar } from '../src/models/Calendar.js';
import { Note } from '../src/models/Note.js';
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

const post = (token, body) => request('POST', '/notes', { token, body });
const list = (token, query) => request('GET', `/notes?${query}`, { token });

// A shared calendar (owner Ann, viewer Bob) with one event; Eve is an outsider.
async function setup() {
  const ann = await registerUser(request);
  const bob = await registerUser(request);
  const eve = await registerUser(request);
  const calendar = await Calendar.create({
    name: 'Team',
    members: [{ user: ann.user._id, role: 'owner' }, { user: bob.user._id, role: 'viewer' }],
  });
  const { body } = await request('POST', '/events', {
    token: ann.token,
    body: {
      calendar: String(calendar._id),
      category: 'arrangement',
      name: 'Retro',
      start: '2026-11-10T22:30:00Z', // 2026-11-11 00:30 in Kyiv
    },
  });
  return {
    ann, bob, eve, calendarId: String(calendar._id), eventId: body.event._id,
  };
}

describe('POST /notes', () => {
  it('creates notes on a day, an event (with its calendar) and a calendar', async () => {
    const { ann, calendarId, eventId } = await setup();

    const day = await post(ann.token, { target: 'day', date: '2026-11-11', text: '  Slept well  ' });
    assert.equal(day.status, 201);
    assert.equal(day.body.note.text, 'Slept well');
    assert.equal(day.body.note.date, '2026-11-11');
    assert.equal(day.body.note.author, ann.user._id);

    const onEvent = await post(ann.token, { target: 'event', event: eventId, text: 'Bring slides' });
    assert.equal(onEvent.status, 201);
    assert.equal(onEvent.body.note.event, eventId);
    assert.equal(onEvent.body.note.calendar, calendarId);

    const onCalendar = await post(ann.token, { target: 'calendar', calendar: calendarId, text: 'Team rules' });
    assert.equal(onCalendar.status, 201);
    assert.equal(onCalendar.body.note.calendar, calendarId);
  });

  it('a viewer may write notes; outsiders and invitees get 404', async () => {
    const {
      ann, bob, eve, calendarId, eventId,
    } = await setup();
    assert.equal((await post(bob.token, { target: 'event', event: eventId, text: 'x' })).status, 201);

    assert.equal((await post(eve.token, { target: 'event', event: eventId, text: 'x' })).status, 404);
    assert.equal((await post(eve.token, { target: 'calendar', calendar: calendarId, text: 'x' })).status, 404);

    await request('POST', `/events/${eventId}/invitees`, { token: ann.token, body: { email: eve.user.email } });
    await request('PATCH', `/events/${eventId}/invitation`, { token: eve.token, body: { status: 'accepted' } });
    assert.equal((await post(eve.token, { target: 'event', event: eventId, text: 'x' })).status, 404);
  });

  const invalid = [
    ['an unknown target', { target: 'week', text: 'x' }, 'target'],
    ['an empty text', { target: 'day', date: '2026-11-11', text: '   ' }, 'text'],
    ['a text over 2000 characters', { target: 'day', date: '2026-11-11', text: 'a'.repeat(2001) }, 'text'],
    ['a day note without a date', { target: 'day', text: 'x' }, 'date'],
    ['an invalid date', { target: 'day', date: '2026-02-30', text: 'x' }, 'date'],
    ['an event note without an event', { target: 'event', text: 'x' }, 'event'],
    ['a calendar note without a calendar', { target: 'calendar', text: 'x' }, 'calendar'],
    ['an invalid event id', { target: 'event', event: 'nope', text: 'x' }, 'event'],
  ];
  for (const [title, body, field] of invalid) {
    it(`rejects ${title} with 400`, async () => {
      const { ann } = await setup();
      const res = await post(ann.token, body);
      assert.equal(res.status, 400);
      assert.ok(res.body.details[field], JSON.stringify(res.body));
    });
  }
});

describe('GET /notes', () => {
  it('?from&to: my day notes and event notes of those days, with the event\'s local day', async () => {
    const {
      ann, bob, eventId,
    } = await setup();
    await request('PATCH', '/users/me', { token: ann.token, body: { timezone: 'Europe/Kyiv' } });
    await post(ann.token, { target: 'day', date: '2026-11-12', text: 'day 12' });
    await post(ann.token, { target: 'day', date: '2026-12-01', text: 'outside' });
    await post(ann.token, { target: 'event', event: eventId, text: 'on retro' });
    await post(bob.token, { target: 'day', date: '2026-11-12', text: 'Bob\'s' });

    const res = await list(ann.token, 'from=2026-11-01&to=2026-11-30');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.notes.map((n) => [n.target, n.date, n.text]), [
      ['event', '2026-11-11', 'on retro'], // 22:30 UTC on the 10th = the 11th in Kyiv
      ['day', '2026-11-12', 'day 12'],
    ]);

    const dates = await list(ann.token, 'from=2026-11-01&to=2026-11-30&fields=date');
    assert.deepEqual(dates.body, { dates: ['2026-11-11', '2026-11-12'] });
  });

  it('?event and ?calendar: my notes only, and only with access', async () => {
    const {
      ann, bob, eve, calendarId, eventId,
    } = await setup();
    await post(ann.token, { target: 'event', event: eventId, text: 'Ann on event' });
    await post(bob.token, { target: 'event', event: eventId, text: 'Bob on event' });
    await post(ann.token, { target: 'calendar', calendar: calendarId, text: 'Ann on calendar' });

    const onEvent = await list(ann.token, `event=${eventId}`);
    assert.deepEqual(onEvent.body.notes.map((n) => n.text), ['Ann on event']);
    const onCalendar = await list(ann.token, `calendar=${calendarId}`);
    assert.deepEqual(onCalendar.body.notes.map((n) => n.text), ['Ann on calendar']);

    assert.equal((await list(eve.token, `event=${eventId}`)).status, 404);
    assert.equal((await list(eve.token, `calendar=${calendarId}`)).status, 404);
  });

  it('exactly one of from&to / event / calendar', async () => {
    const { ann, calendarId, eventId } = await setup();
    assert.equal((await list(ann.token, '')).status, 400);
    assert.equal((await list(ann.token, `event=${eventId}&calendar=${calendarId}`)).status, 400);
    assert.equal((await list(ann.token, 'from=2026-11-01')).status, 400);
  });
});

describe('PATCH / DELETE /notes/:id', () => {
  it('only the author can change or delete a note (others get 404)', async () => {
    const { ann, bob } = await setup();
    const { body } = await post(ann.token, { target: 'day', date: '2026-11-11', text: 'old' });
    const id = body.note._id;

    assert.equal((await request('PATCH', `/notes/${id}`, { token: bob.token, body: { text: 'x' } })).status, 404);
    assert.equal((await request('DELETE', `/notes/${id}`, { token: bob.token })).status, 404);

    const res = await request('PATCH', `/notes/${id}`, { token: ann.token, body: { text: 'new', target: 'event' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.note.text, 'new');
    assert.equal(res.body.note.target, 'day'); // the target never changes

    assert.equal((await request('PATCH', `/notes/${id}`, { token: ann.token, body: { text: '' } })).status, 400);
    assert.equal((await request('DELETE', `/notes/${id}`, { token: ann.token })).status, 204);
    assert.equal(await Note.countDocuments(), 0);
    assert.equal((await request('DELETE', '/notes/not-an-id', { token: ann.token })).status, 400);
  });
});

describe('notes go away with what they belong to', () => {
  async function noted() {
    const s = await setup();
    await post(s.ann.token, { target: 'event', event: s.eventId, text: 'Ann event' });
    await post(s.bob.token, { target: 'event', event: s.eventId, text: 'Bob event' });
    await post(s.ann.token, { target: 'calendar', calendar: s.calendarId, text: 'Ann calendar' });
    await post(s.bob.token, { target: 'calendar', calendar: s.calendarId, text: 'Bob calendar' });
    await post(s.ann.token, { target: 'day', date: '2026-11-11', text: 'Ann day' });
    return s;
  }
  const texts = async () => (await Note.find().sort({ text: 1 })).map((n) => n.text);

  it('deleting the event removes its notes', async () => {
    const { ann, eventId } = await noted();
    await request('DELETE', `/events/${eventId}`, { token: ann.token });
    assert.deepEqual(await texts(), ['Ann calendar', 'Ann day', 'Bob calendar']);
  });

  it('deleting the calendar removes its notes and the notes on its events', async () => {
    const { ann, calendarId } = await noted();
    await request('DELETE', `/calendars/${calendarId}`, { token: ann.token });
    assert.deepEqual(await texts(), ['Ann day']);
  });

  it('leaving the calendar removes my notes on it, not the others\'', async () => {
    const { bob, calendarId } = await noted();
    await request('DELETE', `/calendars/${calendarId}/members/me`, { token: bob.token });
    assert.deepEqual(await texts(), ['Ann calendar', 'Ann day', 'Ann event']);
  });

  it('moving the event: notes follow it; notes of non-members of the new calendar go', async () => {
    const { ann, eventId } = await noted();
    const other = await Calendar.create({ name: 'Solo', members: [{ user: ann.user._id, role: 'owner' }] });

    const res = await request('PATCH', `/events/${eventId}`, { token: ann.token, body: { calendar: String(other._id) } });
    assert.equal(res.status, 200);

    const eventNotes = await Note.find({ target: 'event' });
    assert.deepEqual(eventNotes.map((n) => [n.text, String(n.calendar)]), [['Ann event', String(other._id)]]);
  });
});

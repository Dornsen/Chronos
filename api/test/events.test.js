import {
  describe, it, before, after, beforeEach,
} from 'node:test';
import assert from 'node:assert/strict';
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

// The shared calendar is created directly in the DB: quicker than three API calls,
// and these tests are about events, not sharing (see members.test.js).
async function setupShared() {
  const owner = await registerUser(request);
  const editor = await registerUser(request);
  const viewer = await registerUser(request);
  const outsider = await registerUser(request);

  const calendar = await Calendar.create({
    name: 'Team',
    color: '#123456',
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

async function calendarsOf(token) {
  return (await request('GET', '/calendars', { token })).body.calendars;
}

async function create(token, body) {
  const res = await request('POST', '/events', { token, body });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.event;
}

const meeting = (calendar, extra = {}) => ({
  calendar,
  category: 'arrangement',
  name: 'Standup',
  start: '2026-12-05T10:00:00+02:00',
  ...extra,
});

const range = (from, to, extra = '') => `/events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${extra}`;

describe('POST /events', () => {
  it('creates an arrangement with the default 60 minute duration', async () => {
    const { id, owner } = await setupShared();
    const event = await create(owner.token, meeting(id));

    assert.equal(event.start, '2026-12-05T08:00:00.000Z');
    assert.equal(event.end, '2026-12-05T09:00:00.000Z');
    assert.equal(event.allDay, false);
    assert.equal(event.creator.name, owner.user.name);
    assert.equal(event.color, '#123456'); // calendar color
    assert.equal(event.canEdit, true);
  });

  it('lets an editor create, forbids a viewer, hides the calendar from outsiders', async () => {
    const {
      id, editor, viewer, outsider,
    } = await setupShared();

    assert.equal((await request('POST', '/events', { token: editor.token, body: meeting(id) })).status, 201);
    assert.equal((await request('POST', '/events', { token: viewer.token, body: meeting(id) })).status, 403);
    assert.equal((await request('POST', '/events', { token: outsider.token, body: meeting(id) })).status, 404);
  });

  it('forbids writing to the holidays calendar', async () => {
    const { owner } = await setupShared();
    const holidays = (await calendarsOf(owner.token)).find((c) => c.isHolidays);

    const res = await request('POST', '/events', { token: owner.token, body: meeting(holidays._id) });
    assert.equal(res.status, 403);
  });

  it('paints the event with the creator\'s personal color', async () => {
    const { id, editor } = await setupShared();
    await request('PATCH', `/calendars/${id}/me`, { token: editor.token, body: { eventColor: '#ff0000' } });

    const event = await create(editor.token, meeting(id));
    assert.equal(event.color, '#ff0000');
  });

  it('a reminder is a point in time: end is ignored', async () => {
    const { id, owner } = await setupShared();
    const event = await create(owner.token, meeting(id, {
      category: 'reminder', end: '2026-12-05T18:00:00+02:00',
    }));
    assert.equal(event.end, event.start);
  });

  it('a task has done=false and no location', async () => {
    const { id, owner } = await setupShared();
    const event = await create(owner.token, meeting(id, { category: 'task', location: 'Office' }));

    assert.equal(event.done, false);
    assert.equal(event.location, undefined);
    assert.equal(event.canMarkDone, true);
  });

  it('all-day events are stored as a floating day', async () => {
    const { id, owner } = await setupShared();

    const oneDay = await create(owner.token, meeting(id, { allDay: true, start: '2026-12-05' }));
    assert.equal(oneDay.start, '2026-12-05T00:00:00.000Z');
    assert.equal(oneDay.end, '2026-12-05T23:59:59.999Z');

    const threeDays = await create(owner.token, meeting(id, { allDay: true, start: '2026-12-05', end: '2026-12-07' }));
    assert.equal(threeDays.end, '2026-12-07T23:59:59.999Z');
  });

  it('ignores creator and other fields the client must not set', async () => {
    const { id, owner, editor } = await setupShared();
    const event = await create(owner.token, meeting(id, {
      creator: editor.user._id,
      invitees: [{ email: 'x@y.com' }],
    }));

    assert.equal(event.creator._id, owner.user._id);
    assert.deepEqual(event.invitees, []);
  });

  const invalidCases = [
    ['missing calendar', { calendar: undefined }, 'calendar', 400],
    ['invalid calendar id', { calendar: 'abc' }, 'calendar', 400],
    ['missing name', { name: undefined }, 'name', 400],
    ['invalid category', { category: 'party' }, 'category', 400],
    ['missing start', { start: undefined }, 'start', 400],
    ['start without a time zone', { start: '2026-12-05T10:00:00' }, 'start', 400],
    ['end before start', { end: '2026-12-05T09:00:00+02:00' }, 'end', 400],
    ['allDay with a datetime', { allDay: true }, 'start', 400],
    ['allDay with an impossible date', { allDay: true, start: '2026-02-30' }, 'start', 400],
    ['allDay that is not boolean', { allDay: 'yes' }, 'allDay', 400],
    ['done that is not boolean', { category: 'task', done: 'yes' }, 'done', 400],
  ];

  for (const [title, override, field, status] of invalidCases) {
    it(`returns ${status} for ${title}`, async () => {
      const { id, owner } = await setupShared();
      const res = await request('POST', '/events', { token: owner.token, body: { ...meeting(id), ...override } });

      assert.equal(res.status, status);
      assert.ok(res.body.details?.[field], `expected details.${field}, got ${JSON.stringify(res.body)}`);
    });
  }
});

describe('GET /events (date range)', () => {
  it('returns events that overlap the range, sorted by start', async () => {
    const { id, owner } = await setupShared();
    const at = (start, end, name) => create(owner.token, meeting(id, { name, start, end }));

    await at('2026-12-01T12:00:00Z', '2026-12-01T13:00:00Z', 'inside');
    await at('2026-11-30T23:00:00Z', '2026-12-01T01:00:00Z', 'crosses the start');
    await at('2026-11-30T10:00:00Z', '2026-11-30T11:00:00Z', 'before');
    await at('2026-12-08T00:00:00Z', '2026-12-08T01:00:00Z', 'starts exactly at "to"');
    await create(owner.token, meeting(id, { category: 'reminder', name: 'at "from"', start: '2026-12-01T00:00:00Z' }));

    const res = await request('GET', range('2026-12-01T00:00:00Z', '2026-12-08T00:00:00Z'), { token: owner.token });

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.events.map((e) => e.name), ['crosses the start', 'at "from"', 'inside']);
  });

  it('finds an all-day event from any time zone', async () => {
    const { id, owner } = await setupShared();
    await create(owner.token, meeting(id, { allDay: true, start: '2026-12-01', name: 'Birthday' }));

    // "December 1" as a day in Kyiv (UTC+2), New York (UTC-5) and Kiritimati (UTC+14)
    const ranges = [
      ['2026-12-01T00:00:00+02:00', '2026-12-02T00:00:00+02:00'],
      ['2026-12-01T00:00:00-05:00', '2026-12-02T00:00:00-05:00'],
      ['2026-12-01T00:00:00+14:00', '2026-12-02T00:00:00+14:00'],
    ];
    for (const [from, to] of ranges) {
      const res = await request('GET', range(from, to), { token: owner.token });
      assert.deepEqual(res.body.events.map((e) => e.name), ['Birthday'], `range ${from}`);
    }
  });

  it('skips hidden calendars unless they are asked for', async () => {
    const { id, viewer, owner } = await setupShared();
    await create(owner.token, meeting(id));
    await request('PATCH', `/calendars/${id}/me`, { token: viewer.token, body: { hidden: true } });

    const url = range('2026-12-01T00:00:00Z', '2026-12-31T00:00:00Z');
    assert.equal((await request('GET', url, { token: viewer.token })).body.events.length, 0);
    assert.equal((await request('GET', url, { token: owner.token })).body.events.length, 1);
    assert.equal((await request('GET', `${url}&calendars=${id}`, { token: viewer.token })).body.events.length, 1);
  });

  it('never shows other people\'s events', async () => {
    const { id, owner, outsider } = await setupShared();
    await create(owner.token, meeting(id));
    const url = range('2026-12-01T00:00:00Z', '2026-12-31T00:00:00Z');

    assert.equal((await request('GET', url, { token: outsider.token })).body.events.length, 0);
    assert.equal((await request('GET', `${url}&calendars=${id}`, { token: outsider.token })).status, 404);
  });

  it('filters by categories', async () => {
    const { id, owner } = await setupShared();
    await create(owner.token, meeting(id, { name: 'A' }));
    await create(owner.token, meeting(id, { name: 'R', category: 'reminder' }));
    await create(owner.token, meeting(id, { name: 'T', category: 'task' }));
    const url = range('2026-12-01T00:00:00Z', '2026-12-31T00:00:00Z');

    const res = await request('GET', `${url}&categories=task,reminder`, { token: owner.token });
    assert.deepEqual(res.body.events.map((e) => e.name).sort(), ['R', 'T']);

    const bad = await request('GET', `${url}&categories=party`, { token: owner.token });
    assert.equal(bad.status, 400);
  });

  it('validates the range', async () => {
    const { owner } = await setupShared();
    const get = (url) => request('GET', url, { token: owner.token });

    assert.equal((await get('/events')).status, 400);
    assert.equal((await get(range('2026-12-01T00:00:00', '2026-12-31T00:00:00Z'))).status, 400);
    assert.equal((await get(range('2026-12-31T00:00:00Z', '2026-12-01T00:00:00Z'))).status, 400);
    assert.equal((await get(range('2026-01-01T00:00:00Z', '2027-06-01T00:00:00Z'))).status, 400);
    assert.equal((await get(range('2026-01-01T00:00:00Z', '2026-12-31T00:00:00Z'))).status, 200);
  });
});

describe('GET /events/search', () => {
  it('finds a substring in name or description, case-insensitive', async () => {
    const { id, owner } = await setupShared();
    await create(owner.token, meeting(id, { name: 'Спортзал' }));
    await create(owner.token, meeting(id, { name: 'Call', description: 'about the new SPORT program' }));
    await create(owner.token, meeting(id, { name: 'Lunch' }));

    const ru = await request('GET', `/events/search?q=${encodeURIComponent('спор')}`, { token: owner.token });
    assert.deepEqual(ru.body.events.map((e) => e.name), ['Спортзал']);

    const en = await request('GET', '/events/search?q=sport', { token: owner.token });
    assert.deepEqual(en.body.events.map((e) => e.name), ['Call']);
  });

  it('treats regex characters literally', async () => {
    const { id, owner } = await setupShared();
    await create(owner.token, meeting(id, { name: 'Learn C++' }));
    await create(owner.token, meeting(id, { name: 'Learn C' }));

    const res = await request('GET', `/events/search?q=${encodeURIComponent('c++')}`, { token: owner.token });
    assert.deepEqual(res.body.events.map((e) => e.name), ['Learn C++']);
  });

  it('only searches my calendars and requires q', async () => {
    const { id, owner, outsider } = await setupShared();
    await create(owner.token, meeting(id, { name: 'Secret' }));

    assert.equal((await request('GET', '/events/search?q=secret', { token: outsider.token })).body.events.length, 0);
    assert.equal((await request('GET', '/events/search?q=%20', { token: owner.token })).status, 400);
  });
});

describe('GET /events/:id', () => {
  it('returns the event to any member with the right flags', async () => {
    const { id, owner, viewer } = await setupShared();
    const task = await create(owner.token, meeting(id, { category: 'task' }));

    const res = await request('GET', `/events/${task._id}`, { token: viewer.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.event.canEdit, false);
    assert.equal(res.body.event.canMarkDone, true);
  });

  it('returns 404 to outsiders and 400 for a bad id', async () => {
    const { id, owner, outsider } = await setupShared();
    const event = await create(owner.token, meeting(id));

    assert.equal((await request('GET', `/events/${event._id}`, { token: outsider.token })).status, 404);
    assert.equal((await request('GET', '/events/abc', { token: owner.token })).status, 400);
  });
});

describe('PATCH /events/:id', () => {
  it('an editor can change any event, including the owner\'s', async () => {
    const { id, owner, editor } = await setupShared();
    const event = await create(owner.token, meeting(id));

    const res = await request('PATCH', `/events/${event._id}`, { token: editor.token, body: { name: 'Renamed' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.event.name, 'Renamed');
    assert.equal(res.body.event.creator._id, owner.user._id); // creator does not change
  });

  it('a viewer can only mark tasks as done', async () => {
    const { id, owner, viewer } = await setupShared();
    const task = await create(owner.token, meeting(id, { category: 'task' }));
    const arrangement = await create(owner.token, meeting(id));
    const patch = (event, body) => request('PATCH', `/events/${event._id}`, { token: viewer.token, body });

    const done = await patch(task, { done: true });
    assert.equal(done.status, 200);
    assert.equal(done.body.event.done, true);

    assert.equal((await patch(task, { name: 'x' })).status, 403);
    assert.equal((await patch(task, { done: false, name: 'x' })).status, 403);
    assert.equal((await patch(arrangement, { done: true })).status, 400);
    assert.equal((await patch(task, { done: 'yes' })).status, 400);
  });

  it('moving start keeps the duration', async () => {
    const { id, owner } = await setupShared();
    const event = await create(owner.token, meeting(id, { end: '2026-12-05T12:30:00+02:00' })); // 2.5h

    const res = await request('PATCH', `/events/${event._id}`, {
      token: owner.token, body: { start: '2026-12-06T09:00:00Z' },
    });
    assert.equal(res.body.event.start, '2026-12-06T09:00:00.000Z');
    assert.equal(res.body.event.end, '2026-12-06T11:30:00.000Z');
  });

  it('changing only end keeps start', async () => {
    const { id, owner } = await setupShared();
    const event = await create(owner.token, meeting(id));

    const res = await request('PATCH', `/events/${event._id}`, {
      token: owner.token, body: { end: '2026-12-05T15:00:00Z' },
    });
    assert.equal(res.body.event.start, event.start);
    assert.equal(res.body.event.end, '2026-12-05T15:00:00.000Z');
  });

  it('switching to all-day requires a new start', async () => {
    const { id, owner } = await setupShared();
    const event = await create(owner.token, meeting(id));
    const url = `/events/${event._id}`;

    const noStart = await request('PATCH', url, { token: owner.token, body: { allDay: true } });
    assert.equal(noStart.status, 400);
    assert.ok(noStart.body.details.start);

    const ok = await request('PATCH', url, { token: owner.token, body: { allDay: true, start: '2026-12-05' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.event.start, '2026-12-05T00:00:00.000Z');
    assert.equal(ok.body.event.end, '2026-12-05T23:59:59.999Z');
  });

  it('changing the category drops fields of the old one', async () => {
    const { id, owner } = await setupShared();
    const event = await create(owner.token, meeting(id, { location: 'Office' }));
    assert.equal(event.location, 'Office');

    const res = await request('PATCH', `/events/${event._id}`, { token: owner.token, body: { category: 'task' } });
    assert.equal(res.body.event.location, undefined);
    assert.equal(res.body.event.done, false);
  });

  it('moves an event to another calendar only with editor rights in both', async () => {
    const { id, owner, editor } = await setupShared();
    const event = await create(owner.token, meeting(id));
    const ownerMain = (await calendarsOf(owner.token)).find((c) => c.isMain);
    const editorMain = (await calendarsOf(editor.token)).find((c) => c.isMain);
    const url = `/events/${event._id}`;

    // the editor is not a member of the owner's main calendar
    assert.equal((await request('PATCH', url, { token: editor.token, body: { calendar: ownerMain._id } })).status, 404);

    const moved = await request('PATCH', url, { token: editor.token, body: { calendar: editorMain._id } });
    assert.equal(moved.status, 200);
    assert.equal((await Event.findById(event._id)).calendar.toString(), editorMain._id);
  });

  it('a viewer of the target calendar cannot move events into it', async () => {
    const { id, viewer } = await setupShared();
    const viewerMain = (await calendarsOf(viewer.token)).find((c) => c.isMain);
    const event = await create(viewer.token, meeting(viewerMain._id));

    const res = await request('PATCH', `/events/${event._id}`, { token: viewer.token, body: { calendar: id } });
    assert.equal(res.status, 403);
    assert.equal(await Event.countDocuments({ calendar: id }), 0);
  });

  it('returns 400 when there is nothing to update', async () => {
    const { id, owner } = await setupShared();
    const event = await create(owner.token, meeting(id));
    const res = await request('PATCH', `/events/${event._id}`, { token: owner.token, body: { creator: 'x' } });
    assert.equal(res.status, 400);
  });
});

describe('event color', () => {
  it('own color wins over the creator\'s eventColor and the calendar color', async () => {
    const { id, editor } = await setupShared();
    await request('PATCH', `/calendars/${id}/me`, { token: editor.token, body: { eventColor: '#ff0000' } });

    const plain = await create(editor.token, meeting(id));
    assert.equal(plain.color, '#ff0000');
    assert.equal(plain.customColor, null);

    const colored = await create(editor.token, meeting(id, { color: '#00ff00' }));
    assert.equal(colored.color, '#00ff00');
    assert.equal(colored.customColor, '#00ff00');
  });

  it('PATCH sets the color, null resets it to the fallback', async () => {
    const { id, owner } = await setupShared();
    const event = await create(owner.token, meeting(id));

    const set = await request('PATCH', `/events/${event._id}`, { token: owner.token, body: { color: '#abcdef' } });
    assert.equal(set.status, 200);
    assert.equal(set.body.event.color, '#abcdef');
    assert.equal(set.body.event.customColor, '#abcdef');

    const reset = await request('PATCH', `/events/${event._id}`, { token: owner.token, body: { color: null } });
    assert.equal(reset.status, 200);
    assert.equal(reset.body.event.color, '#123456'); // calendar color again
    assert.equal(reset.body.event.customColor, null);
  });

  it('changing only the color does not move the event', async () => {
    const { id, owner } = await setupShared();
    const event = await create(owner.token, meeting(id, { end: '2026-12-05T12:30:00+02:00' }));

    const res = await request('PATCH', `/events/${event._id}`, { token: owner.token, body: { color: '#abcdef' } });
    assert.equal(res.body.event.start, event.start);
    assert.equal(res.body.event.end, event.end);
  });

  it('the color is visible to other members in the range query', async () => {
    const { id, owner, viewer } = await setupShared();
    await create(owner.token, meeting(id, { color: '#abcdef' }));

    const res = await request('GET', range('2026-12-01T00:00:00Z', '2026-12-31T00:00:00Z'), { token: viewer.token });
    assert.equal(res.body.events[0].color, '#abcdef');
  });

  it('an editor may recolor any event, a viewer may not', async () => {
    const {
      id, owner, editor, viewer,
    } = await setupShared();
    const event = await create(owner.token, meeting(id));

    const byEditor = await request('PATCH', `/events/${event._id}`, { token: editor.token, body: { color: '#111111' } });
    const byViewer = await request('PATCH', `/events/${event._id}`, { token: viewer.token, body: { color: '#222222' } });

    assert.equal(byEditor.status, 200);
    assert.equal(byViewer.status, 403);
  });

  for (const bad of ['red', '#fff', '#12345g', 123, {}, ['#123456'], '']) {
    it(`returns 400 for color ${JSON.stringify(bad)}`, async () => {
      const { id, owner } = await setupShared();

      const res = await request('POST', '/events', { token: owner.token, body: meeting(id, { color: bad }) });
      assert.equal(res.status, 400);
      assert.ok(res.body.details.color);
    });
  }
});

describe('DELETE /events/:id', () => {
  it('an editor can delete any event; viewer cannot; outsider gets 404', async () => {
    const {
      id, owner, editor, viewer, outsider,
    } = await setupShared();
    const event = await create(owner.token, meeting(id));
    const url = `/events/${event._id}`;

    assert.equal((await request('DELETE', url, { token: viewer.token })).status, 403);
    assert.equal((await request('DELETE', url, { token: outsider.token })).status, 404);
    assert.equal((await request('DELETE', url, { token: editor.token })).status, 204);
    assert.equal((await request('GET', url, { token: owner.token })).status, 404);
  });
});

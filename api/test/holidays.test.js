import {
  describe, it, before, after, beforeEach,
} from 'node:test';
import assert from 'node:assert/strict';
import { Calendar } from '../src/models/Calendar.js';
import { Event } from '../src/models/Event.js';
import { HolidayCache } from '../src/models/HolidayCache.js';
import { resetHolidayState } from '../src/services/holidayService.js';
import {
  startTestServer, clearDb, makeRequest, registerUser, fakeNager,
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

const Y = new Date().getUTCFullYear();

// Shaped like real Nager.Date answers.
const holiday = (date, localName, name, extra = {}) => ({
  date, localName, name, countryCode: 'UA', global: true, types: ['Public'], ...extra,
});

function seedUkraine() {
  fakeNager.holidays.set(`UA-${Y}`, [
    holiday(`${Y}-01-01`, 'Новий Рік', "New Year's Day"),
    holiday(`${Y}-04-12`, 'Великдень', 'Easter Sunday'),
    holiday(`${Y}-04-12`, 'Великдень', 'Easter Sunday', { types: ['Bank'] }), // duplicate
    holiday(`${Y}-06-01`, 'Regional day', 'Regional day', { global: false }), // not national
  ]);
  fakeNager.holidays.set(`UA-${Y + 1}`, [holiday(`${Y + 1}-05-02`, 'Великдень', 'Easter Sunday')]);
}

const iso = (date) => `${date}T00:00:00Z`;
const range = (from, to) => `/events?from=${encodeURIComponent(iso(from))}&to=${encodeURIComponent(iso(to))}`;

async function holidaysCalendar(token) {
  const res = await request('GET', '/calendars', { token });
  return res.body.calendars.find((c) => c.isHolidays);
}

const holidayPaths = () => fakeNager.requests.filter((p) => p.startsWith('/PublicHolidays'));

describe('holidays calendar', () => {
  it('registration fills this and next year as all-day read-only events', async () => {
    seedUkraine();
    const { token } = await registerUser(request, { region: 'UA' });

    const res = await request('GET', range(`${Y}-04-01`, `${Y}-05-01`), { token });
    assert.equal(res.status, 200);
    assert.equal(res.body.events.length, 1); // duplicate and regional entries dropped

    const easter = res.body.events[0];
    assert.equal(easter.name, 'Великдень');
    assert.equal(easter.description, 'Easter Sunday');
    assert.equal(easter.allDay, true);
    assert.equal(easter.start, `${Y}-04-12T00:00:00.000Z`);
    assert.equal(easter.end, `${Y}-04-12T23:59:59.999Z`);
    assert.equal(easter.category, 'reminder');
    assert.equal(easter.canEdit, false);
    assert.equal(easter.creator, null);
    assert.equal(easter.holidayKey, undefined);

    assert.deepEqual(holidayPaths().sort(), [`/PublicHolidays/${Y}/UA`, `/PublicHolidays/${Y + 1}/UA`].sort());
  });

  it('search finds Easter of this and next year', async () => {
    seedUkraine();
    const { token } = await registerUser(request, { region: 'UA' });

    const res = await request('GET', `/events/search?q=${encodeURIComponent('великдень')}`, { token });
    assert.deepEqual(res.body.events.map((e) => e.start.slice(0, 10)), [`${Y}-04-12`, `${Y + 1}-05-02`]);
  });

  it('holiday events cannot be edited or deleted, even by the owner', async () => {
    seedUkraine();
    const { token } = await registerUser(request, { region: 'UA' });
    const [easter] = (await request('GET', range(`${Y}-04-01`, `${Y}-05-01`), { token })).body.events;

    assert.equal((await request('PATCH', `/events/${easter._id}`, { token, body: { name: 'x' } })).status, 403);
    assert.equal((await request('DELETE', `/events/${easter._id}`, { token })).status, 403);
  });

  it('reading again creates no duplicates and does not call the API again', async () => {
    seedUkraine();
    const { token } = await registerUser(request, { region: 'UA' });
    const calls = holidayPaths().length;

    await request('GET', range(`${Y}-01-01`, `${Y + 1}-01-01`), { token });
    await request('GET', range(`${Y}-01-01`, `${Y + 1}-01-01`), { token });

    assert.equal(holidayPaths().length, calls);
    const calendar = await holidaysCalendar(token);
    assert.equal(await Event.countDocuments({ calendar: calendar._id }), 3);
  });

  it('parallel reads of a new year do not duplicate holidays', async () => {
    fakeNager.holidays.set(`UA-${Y + 2}`, [holiday(`${Y + 2}-01-01`, 'Новий Рік', "New Year's Day")]);
    const { token } = await registerUser(request, { region: 'UA' });

    await Promise.all([1, 2, 3].map(() => request('GET', range(`${Y + 2}-01-01`, `${Y + 2}-02-01`), { token })));

    const calendar = await holidaysCalendar(token);
    assert.equal(await Event.countDocuments({ calendar: calendar._id, start: new Date(iso(`${Y + 2}-01-01`)) }), 1);
  });

  it('other years are loaded on demand when the calendar is opened there', async () => {
    fakeNager.holidays.set(`UA-${Y + 3}`, [holiday(`${Y + 3}-08-24`, 'День Незалежності', 'Independence Day')]);
    const { token } = await registerUser(request, { region: 'UA' });

    const res = await request('GET', range(`${Y + 3}-08-01`, `${Y + 3}-09-01`), { token });
    assert.equal(res.body.events.length, 1);
    assert.equal(res.body.events[0].name, 'День Незалежності');
  });

  it('years far from today are not requested', async () => {
    const { token } = await registerUser(request, { region: 'UA' });
    await request('GET', range(`${Y + 50}-01-01`, `${Y + 50}-12-01`), { token });

    assert.ok(!holidayPaths().some((p) => p.includes(String(Y + 50))));
  });

  it('a hidden holidays calendar is not synced or shown', async () => {
    const { token } = await registerUser(request, { region: 'UA' });
    const calendar = await holidaysCalendar(token);
    await request('PATCH', `/calendars/${calendar._id}/me`, { token, body: { hidden: true } });
    fakeNager.holidays.set(`UA-${Y + 2}`, [holiday(`${Y + 2}-01-01`, 'Новий Рік', "New Year's Day")]);
    const calls = holidayPaths().length;

    const res = await request('GET', range(`${Y + 2}-01-01`, `${Y + 2}-02-01`), { token });
    assert.equal(res.body.events.length, 0);
    assert.equal(holidayPaths().length, calls);
  });

  it('users of the same country share the cache: the API is asked once', async () => {
    seedUkraine();
    await registerUser(request, { region: 'UA' });
    const calls = holidayPaths().length;

    const { token } = await registerUser(request, { region: 'UA' });
    assert.equal(holidayPaths().length, calls);

    const res = await request('GET', range(`${Y}-04-01`, `${Y}-05-01`), { token });
    assert.equal(res.body.events[0].name, 'Великдень');
    assert.equal(await HolidayCache.countDocuments(), 2);
  });
});

describe('holidays API unavailable', () => {
  it('registration still works; holidays appear once the API is back', async () => {
    seedUkraine();
    fakeNager.down = true;
    const { token } = await registerUser(request, { region: 'UA' });

    const empty = await request('GET', range(`${Y}-04-01`, `${Y}-05-01`), { token });
    assert.equal(empty.status, 200);
    assert.equal(empty.body.events.length, 0);

    fakeNager.down = false;
    resetHolidayState(); // as if the 10 minute pause has passed

    const filled = await request('GET', range(`${Y}-04-01`, `${Y}-05-01`), { token });
    assert.equal(filled.body.events.length, 1);
  });

  it('after a failure the API is not hammered on every request', async () => {
    fakeNager.down = true;
    const { token } = await registerUser(request, { region: 'UA' });
    const calls = fakeNager.requests.length;

    await request('GET', range(`${Y}-01-01`, `${Y}-02-01`), { token });
    await request('GET', range(`${Y}-01-01`, `${Y}-02-01`), { token });

    assert.equal(fakeNager.requests.length, calls);
  });

  it('falls back to an outdated cache', async () => {
    await HolidayCache.create({
      country: 'UA',
      year: Y,
      holidays: [{ date: `${Y}-04-12`, name: 'Easter Sunday', localName: 'Великдень' }],
      fetchedAt: new Date('2000-01-01'),
    });
    fakeNager.down = true;
    const { token } = await registerUser(request, { region: 'UA' });

    const res = await request('GET', range(`${Y}-04-01`, `${Y}-05-01`), { token });
    assert.equal(res.body.events[0].name, 'Великдень');
  });

  it('accepts any well-formed region when the country list cannot be loaded', async () => {
    fakeNager.down = true;
    const res = await request('POST', '/auth/register', {
      body: {
        email: 'fr@example.com', login: 'fr_user', password: 'password123', name: 'Fr', region: 'FR',
      },
    });
    assert.equal(res.status, 201);
  });
});

describe('region validation on register', () => {
  it('rejects a country the holidays API does not know', async () => {
    const res = await request('POST', '/auth/register', {
      body: {
        email: 'x@example.com', login: 'x_user', password: 'password123', name: 'Xx', region: 'XX',
      },
    });

    assert.equal(res.status, 400);
    assert.ok(res.body.details.region);
    assert.equal(await Calendar.countDocuments(), 0);
  });
});

describe('PATCH /users/me', () => {
  const patchMe = (token, body) => request('PATCH', '/users/me', { token, body });

  it('changing the region switches the holidays calendar to the new country', async () => {
    seedUkraine();
    fakeNager.holidays.set(`DE-${Y}`, [holiday(`${Y}-10-03`, 'Tag der Deutschen Einheit', 'German Unity Day')]);
    const { token } = await registerUser(request, { region: 'UA' });

    const res = await patchMe(token, { region: 'de' });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.region, 'DE');

    const calendar = await holidaysCalendar(token);
    assert.equal(calendar.name, 'Holidays (DE)');
    assert.equal(calendar.holidayCountry, undefined); // internal field, not in the API

    const { events } = (await request('GET', range(`${Y}-01-01`, `${Y + 1}-01-01`), { token })).body;
    assert.deepEqual(events.map((e) => e.name), ['Tag der Deutschen Einheit']);
  });

  it('the same region (any case) does not touch the calendar', async () => {
    seedUkraine();
    const { token } = await registerUser(request, { region: 'UA' });
    const calls = holidayPaths().length;

    assert.equal((await patchMe(token, { region: 'ua' })).status, 200);
    assert.equal(holidayPaths().length, calls);
  });

  it('rejects an unsupported or malformed region', async () => {
    const { token } = await registerUser(request);

    for (const region of ['XX', 'Ukraine', null, 42]) {
      const res = await patchMe(token, { region });
      assert.equal(res.status, 400, `region ${region}`);
      assert.ok(res.body.details.region);
    }
  });

  it('updates name, login and avatar; null removes the avatar', async () => {
    const { token } = await registerUser(request);

    const res = await patchMe(token, { name: 'New Name', login: 'New_Login', avatar: 'https://example.com/a.png' });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.name, 'New Name');
    assert.equal(res.body.user.login, 'new_login');
    assert.equal(res.body.user.avatar, 'https://example.com/a.png');

    const cleared = await patchMe(token, { avatar: null });
    assert.equal(cleared.body.user.avatar, undefined);

    const me = await request('GET', '/auth/me', { token });
    assert.equal(me.body.user.login, 'new_login');
  });

  it('keeps the own login without a conflict, rejects someone else\'s', async () => {
    const ann = await registerUser(request);
    const bob = await registerUser(request);

    assert.equal((await patchMe(ann.token, { login: ann.user.login.toUpperCase() })).status, 200);

    const taken = await patchMe(ann.token, { login: bob.user.login });
    assert.equal(taken.status, 409);
    assert.ok(taken.body.details.login);
  });

  it('ignores fields that are not editable here and rejects an empty body', async () => {
    const { token, user } = await registerUser(request);

    const res = await patchMe(token, { email: 'hack@example.com', passwordHash: 'x', name: 'Ok Name' });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, user.email);

    assert.equal((await patchMe(token, { email: 'hack@example.com' })).status, 400);
  });

  const invalid = [
    ['empty login', { login: '' }, 'login'],
    ['null login', { login: null }, 'login'],
    ['bad login', { login: 'no spaces' }, 'login'],
    ['short name', { name: 'A' }, 'name'],
    ['null name', { name: null }, 'name'],
    ['object avatar', { avatar: {} }, 'avatar'],
  ];
  for (const [title, body, field] of invalid) {
    it(`returns 400 for ${title}`, async () => {
      const { token } = await registerUser(request);
      const res = await patchMe(token, body);

      assert.equal(res.status, 400);
      assert.ok(res.body.details[field]);
    });
  }

  it('requires a token', async () => {
    assert.equal((await request('PATCH', '/users/me', { body: { name: 'Xx' } })).status, 401);
  });
});

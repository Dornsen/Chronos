import {
  describe, it, before, after, beforeEach,
} from 'node:test';
import assert from 'node:assert/strict';
import { Calendar } from '../src/models/Calendar.js';
import { Event } from '../src/models/Event.js';
import { MoodEntry } from '../src/models/MoodEntry.js';
import { Note } from '../src/models/Note.js';
import { addDays, localDay } from '../src/utils/dates.js';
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

const put = (token, date, body) => request('PUT', `/mood/${date}`, { token, body });
const settings = (token, mood) => request('PATCH', '/users/me/settings', { token, body: { mood } });
const todayUtc = () => localDay(new Date(), 'UTC');

describe('settings and time zone', () => {
  it('new users get the default mood settings', async () => {
    const { user } = await registerUser(request);
    assert.deepEqual(user.settings.mood, {
      enabled: true,
      showOnMonth: true,
      yearMap: true,
      checkIn: true,
      checkInTime: '21:00',
      feelings: ['calm', 'focused', 'tired', 'anxious', 'proud', 'grateful', 'social'],
    });
  });

  it('PATCH /users/me/settings changes only the keys sent; feelings are trimmed and deduplicated', async () => {
    const { token } = await registerUser(request);
    const res = await settings(token, { checkInTime: '22:30', feelings: [' calm ', 'Calm', 'sleepy'] });

    assert.equal(res.status, 200);
    assert.equal(res.body.user.settings.mood.checkInTime, '22:30');
    assert.deepEqual(res.body.user.settings.mood.feelings, ['calm', 'sleepy']);
    assert.equal(res.body.user.settings.mood.enabled, true);
  });

  const invalid = [
    ['enabled: "no"', { enabled: 'no' }, 'mood.enabled'],
    ['checkInTime: "25:00"', { checkInTime: '25:00' }, 'mood.checkInTime'],
    ['checkInTime: "9:00"', { checkInTime: '9:00' }, 'mood.checkInTime'],
    ['a feeling over 20 characters', { feelings: ['a'.repeat(21)] }, 'mood.feelings'],
    ['21 feelings', { feelings: Array.from({ length: 21 }, (_, i) => `f${i}`) }, 'mood.feelings'],
    ['an empty feeling', { feelings: ['calm', ' '] }, 'mood.feelings'],
  ];
  for (const [title, mood, field] of invalid) {
    it(`rejects ${title} with 400`, async () => {
      const { token } = await registerUser(request);
      const res = await settings(token, mood);
      assert.equal(res.status, 400);
      assert.ok(res.body.details[field], JSON.stringify(res.body));
    });
  }

  it('400 when nothing to update', async () => {
    const { token } = await registerUser(request);
    assert.equal((await request('PATCH', '/users/me/settings', { token, body: {} })).status, 400);
    assert.equal((await settings(token, { unknown: 1 })).status, 400);
  });

  it('PATCH /users/me accepts an IANA time zone and rejects others', async () => {
    const { token } = await registerUser(request);
    const ok = await request('PATCH', '/users/me', { token, body: { timezone: 'Europe/Kyiv' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.user.timezone, 'Europe/Kyiv');

    const bad = await request('PATCH', '/users/me', { token, body: { timezone: 'Mars/Olympus' } });
    assert.equal(bad.status, 400);
    assert.ok(bad.body.details.timezone);
  });
});

describe('mood entries', () => {
  it('PUT saves a day, saving again overwrites it', async () => {
    const { token } = await registerUser(request);
    let res = await put(token, '2026-11-20', { level: 4, feelings: ['calm', 'proud', 'calm'] });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.entry, { date: '2026-11-20', level: 4, feelings: ['calm', 'proud'] });

    res = await put(token, '2026-11-20', { level: 2 });
    assert.deepEqual(res.body.entry, { date: '2026-11-20', level: 2, feelings: [] });
    assert.equal(await MoodEntry.countDocuments(), 1);
  });

  const invalid = [
    ['level 0', { level: 0 }, 'level'],
    ['level 6', { level: 6 }, 'level'],
    ['level 2.5', { level: 2.5 }, 'level'],
    ['level "3"', { level: '3' }, 'level'],
    ['no level', {}, 'level'],
    ['a feeling not in the list', { level: 3, feelings: ['hungry'] }, 'feelings'],
    ['feelings that are not a list', { level: 3, feelings: 'calm' }, 'feelings'],
  ];
  for (const [title, body, field] of invalid) {
    it(`rejects ${title} with 400`, async () => {
      const { token } = await registerUser(request);
      const res = await put(token, '2026-11-20', body);
      assert.equal(res.status, 400);
      assert.ok(res.body.details[field], JSON.stringify(res.body));
    });
  }

  it('more than 10 feelings is rejected', async () => {
    const { token } = await registerUser(request);
    const many = Array.from({ length: 11 }, (_, i) => `f${i}`);
    await settings(token, { feelings: many });
    const res = await put(token, '2026-11-20', { level: 3, feelings: many });
    assert.equal(res.status, 400);
    assert.match(res.body.details.feelings, /At most 10/);
  });

  it('rejects an invalid date and a future day (in the user\'s time zone)', async () => {
    const { token } = await registerUser(request);
    await request('PATCH', '/users/me', { token, body: { timezone: 'Europe/Kyiv' } });
    const today = localDay(new Date(), 'Europe/Kyiv');

    assert.equal((await put(token, '2026-02-30', { level: 3 })).status, 400);
    assert.equal((await put(token, 'today', { level: 3 })).status, 400);
    const future = await put(token, addDays(today, 1), { level: 3 });
    assert.equal(future.status, 400);
    assert.match(future.body.details.date, /future/);
    assert.equal((await put(token, today, { level: 3 })).status, 200);
  });

  it('GET returns my entries of the range only, sorted', async () => {
    const ann = await registerUser(request);
    const bob = await registerUser(request);
    await put(ann.token, '2026-11-03', { level: 5 });
    await put(ann.token, '2026-11-01', { level: 1 });
    await put(ann.token, '2026-10-31', { level: 3 });
    await put(bob.token, '2026-11-02', { level: 4 });

    const res = await request('GET', '/mood?from=2026-11-01&to=2026-11-30', { token: ann.token });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.entries.map((e) => [e.date, e.level]), [['2026-11-01', 1], ['2026-11-03', 5]]);
  });

  it('GET validates the range (format, order, at most 400 days)', async () => {
    const { token } = await registerUser(request);
    const get = (q) => request('GET', `/mood?${q}`, { token });
    assert.equal((await get('from=2026-11-01')).status, 400);
    assert.equal((await get('from=2026-11-10&to=2026-11-01')).status, 400);
    assert.equal((await get('from=2025-01-01&to=2026-12-31')).status, 400);
    assert.equal((await get('from=2026-01-01&to=2026-12-31')).status, 200);
  });

  it('DELETE /mood/:date removes one day, DELETE /mood all of them', async () => {
    const ann = await registerUser(request);
    const bob = await registerUser(request);
    await put(ann.token, '2026-11-01', { level: 1 });
    await put(ann.token, '2026-11-02', { level: 2 });
    await put(bob.token, '2026-11-02', { level: 2 });

    assert.equal((await request('DELETE', '/mood/2026-11-01', { token: ann.token })).status, 204);
    assert.equal(await MoodEntry.countDocuments({ user: ann.user._id }), 1);

    assert.equal((await request('DELETE', '/mood', { token: ann.token })).status, 204);
    assert.equal(await MoodEntry.countDocuments({ user: ann.user._id }), 0);
    assert.equal(await MoodEntry.countDocuments({ user: bob.user._id }), 1);
  });

  it('requires a token', async () => {
    assert.equal((await request('GET', '/mood?from=2026-11-01&to=2026-11-02')).status, 401);
  });
});

describe('mood turned off', () => {
  it('mood routes answer 403 mood_disabled; export and delete still work; data is kept', async () => {
    const { token } = await registerUser(request);
    await put(token, '2026-11-01', { level: 4 });
    await settings(token, { enabled: false });

    for (const [method, path, body] of [
      ['GET', '/mood?from=2026-11-01&to=2026-11-30'],
      ['PUT', '/mood/2026-11-02', { level: 3 }],
      ['DELETE', '/mood/2026-11-01'],
      ['GET', '/mood/stats?month=2026-11'],
    ]) {
      const res = await request(method, path, { token, body });
      assert.equal(res.status, 403, path);
      assert.equal(res.body.error, 'mood_disabled');
    }
    assert.equal(await MoodEntry.countDocuments(), 1);

    assert.equal((await request('GET', '/mood/export', { token })).status, 200);
    assert.equal((await request('DELETE', '/mood', { token })).status, 204);

    await settings(token, { enabled: true });
    assert.equal((await request('GET', '/mood?from=2026-11-01&to=2026-11-30', { token })).status, 200);
  });
});

describe('GET /mood/stats', () => {
  const day = (d) => ({ start: new Date(`${d}T00:00:00Z`), end: new Date(`${d}T23:59:59.999Z`), allDay: true });

  async function seed() {
    const ann = await registerUser(request);
    const sport = await Calendar.create({ name: 'Sport', members: [{ user: ann.user._id, role: 'owner' }] });
    const study = await Calendar.create({ name: 'Study', members: [{ user: ann.user._id, role: 'owner' }] });
    const others = await Calendar.create({ name: 'Not mine', members: [{ user: (await registerUser(request)).user._id, role: 'owner' }] });

    // Sport days are bright, other days are low. Study has events on too few logged days.
    const levels = {
      '2025-11-03': 5,
      '2025-11-04': 5,
      '2025-11-05': 4,
      '2025-11-06': 5,
      '2025-11-10': 2,
      '2025-11-11': 1,
      '2025-11-12': 2,
      '2025-11-13': 3,
    };
    await MoodEntry.create(
      Object.entries(levels).map(([date, level]) => ({ user: ann.user._id, date, level })),
    );
    const event = (calendar, d) => ({
      calendar: calendar._id, creator: ann.user._id, category: 'arrangement', name: 'x', ...day(d),
    });
    await Event.create([
      ...['2025-11-03', '2025-11-04', '2025-11-05', '2025-11-06'].map((d) => event(sport, d)),
      ...['2025-11-10', '2025-11-11'].map((d) => event(study, d)),
      ...['2025-11-10', '2025-11-11', '2025-11-12'].map((d) => event(others, d)),
    ]);
    return { ann, sport };
  }

  it('month: logged, days, average, distribution, byCalendar', async () => {
    const { ann, sport } = await seed();
    const res = await request('GET', '/mood/stats?month=2025-11', { token: ann.token });

    assert.equal(res.status, 200);
    assert.equal(res.body.period, '2025-11');
    assert.equal(res.body.logged, 8);
    assert.equal(res.body.days, 30); // a past month: all its days have come
    assert.equal(res.body.average, 3.4); // 27 / 8 = 3.375
    assert.deepEqual(res.body.distribution, {
      1: 1, 2: 2, 3: 1, 4: 1, 5: 3,
    });
    // Sport: 4.75 on its days vs 2.0 on the others. Study (2 days) and a stranger's calendar: none.
    assert.deepEqual(res.body.byCalendar, [{
      calendar: String(sport._id), name: 'Sport', delta: 2.8, days: 4,
    }]);
    assert.equal(res.body.bestMonth, undefined);
  });

  it('year: bestMonth needs at least 5 records', async () => {
    const { ann } = await seed();
    await MoodEntry.create(['2025-03-01', '2025-03-02', '2025-03-03', '2025-03-04']
      .map((date) => ({ user: ann.user._id, date, level: 5 })));

    const res = await request('GET', '/mood/stats?year=2025', { token: ann.token });
    assert.equal(res.body.logged, 12);
    assert.equal(res.body.days, 365);
    // March has a higher average but only 4 records.
    assert.deepEqual(res.body.bestMonth, { month: '2025-11', average: 3.4 });
  });

  it('an empty period: zeros and nulls, no crash', async () => {
    const { token } = await registerUser(request);
    const res = await request('GET', '/mood/stats?month=2025-02', { token });
    assert.equal(res.body.logged, 0);
    assert.equal(res.body.days, 28);
    assert.equal(res.body.average, null);
    assert.deepEqual(res.body.byCalendar, []);
    assert.equal(res.body.streak, 0);
  });

  it('the current month counts days only up to today', async () => {
    const { token } = await registerUser(request);
    const today = todayUtc();
    const res = await request('GET', `/mood/stats?month=${today.slice(0, 7)}`, { token });
    assert.equal(res.body.days, Number(today.slice(8, 10)));
  });

  it('streak: days in a row up to today, or up to yesterday if today is not logged', async () => {
    const { user, token } = await registerUser(request);
    const today = todayUtc();
    const add = (dates) => MoodEntry.create(
      dates.map((date) => ({ user: user._id, date, level: 3 })),
    );
    const stats = async () => (await request('GET', `/mood/stats?month=${today.slice(0, 7)}`, { token })).body.streak;

    await add([1, 2, 3, 5].map((n) => addDays(today, -n))); // a gap 4 days ago
    assert.equal(await stats(), 3);

    await add([today]);
    assert.equal(await stats(), 4);
  });

  it('timed events count on the user\'s local day', async () => {
    const { user, token } = await registerUser(request);
    await request('PATCH', '/users/me', { token, body: { timezone: 'Europe/Kyiv' } });
    const work = await Calendar.create({ name: 'Work', members: [{ user: user._id, role: 'owner' }] });
    // 23:30 UTC on the 2nd..5th = after midnight in Kyiv, so on the 3rd..6th locally.
    await Event.create(['02', '03', '04', '05'].map((d) => ({
      calendar: work._id,
      creator: user._id,
      category: 'reminder',
      name: 'late',
      start: new Date(`2025-11-${d}T23:30:00Z`),
    })));
    await MoodEntry.create([
      ...['03', '04', '05', '06'].map((d) => ({ user: user._id, date: `2025-11-${d}`, level: 1 })),
      ...['20', '21', '22'].map((d) => ({ user: user._id, date: `2025-11-${d}`, level: 5 })),
    ]);

    const res = await request('GET', '/mood/stats?month=2025-11', { token });
    assert.deepEqual(res.body.byCalendar.map((c) => [c.name, c.delta, c.days]), [['Work', -4, 4]]);
  });

  it('validates month and year', async () => {
    const { token } = await registerUser(request);
    for (const q of ['', 'month=2025-13', 'month=2025-1', 'year=25', 'month=x']) {
      assert.equal((await request('GET', `/mood/stats?${q}`, { token })).status, 400, q);
    }
  });
});

describe('GET /mood/export', () => {
  it('downloads my entries and day notes as a JSON file', async () => {
    const ann = await registerUser(request);
    const bob = await registerUser(request);
    await request('PATCH', '/users/me', { token: ann.token, body: { timezone: 'Asia/Tbilisi' } });
    await put(ann.token, '2026-11-02', { level: 4, feelings: ['calm'] });
    await put(bob.token, '2026-11-02', { level: 1 });
    await request('POST', '/notes', { token: ann.token, body: { target: 'day', date: '2026-11-02', text: 'Good run' } });
    await request('POST', '/notes', { token: bob.token, body: { target: 'day', date: '2026-11-02', text: 'Bob' } });

    const res = await fetch(`${server.baseUrl}/mood/export`, { headers: { Authorization: `Bearer ${ann.token}` } });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-disposition'), /attachment; filename="?chronos-mood-\d{4}-\d{2}-\d{2}\.json"?$/);

    const data = await res.json();
    assert.equal(data.timezone, 'Asia/Tbilisi');
    assert.deepEqual(data.entries, [{ date: '2026-11-02', level: 4, feelings: ['calm'] }]);
    assert.deepEqual(data.dayNotes.map((n) => [n.date, n.text]), [['2026-11-02', 'Good run']]);
    assert.equal(await Note.countDocuments(), 2);
  });
});

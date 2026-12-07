import { Calendar } from '../models/Calendar.js';
import { Event } from '../models/Event.js';
import { MoodEntry } from '../models/MoodEntry.js';
import {
  MAX_FEELINGS_PER_ENTRY, MOOD_MAX_LEVEL, MOOD_MIN_LEVEL,
} from '../config/constants.js';
import { badRequest, forbidden } from '../utils/errors.js';
import { pickFields } from '../utils/validate.js';
import {
  addDays, countDays, daysFromTo, localDay, parseDay,
} from '../utils/dates.js';
import {
  dayNotesBetween, eventDays, parseDayRange, timeZoneOf,
} from './noteService.js';

/*
 * Mood tracker: one level 1..5 (+ feelings) per user and local day.
 * Only the user sees their mood; every query filters by the user from the token.
 */

const MIN_DAYS_FOR_DELTA = 3; // fewer days in a group: the number would be random
const MIN_ENTRIES_FOR_BEST_MONTH = 5;
const MAX_STREAK_DAYS = 3660;
// Ahead of every time zone (UTC+14): used as "today" when the user's zone is unknown,
// so nobody is refused today's entry just because UTC is still on yesterday.
const FURTHEST_ZONE = 'Pacific/Kiritimati';

// The mood routes answer 403 { error: 'mood_disabled' } when the tracker is off
// (except export and deleting the history).
export function assertMoodEnabled(user) {
  if (!user.settings?.mood?.enabled) throw forbidden('mood_disabled');
}

export const todayOf = (user) => localDay(new Date(), timeZoneOf(user));

const round1 = (n) => Math.round(n * 10) / 10;
const mean = (levels) => levels.reduce((sum, l) => sum + l, 0) / levels.length;
// Rounded to 0.1 for the answer; null when there is nothing to average.
const average = (levels) => (levels.length === 0 ? null : round1(mean(levels)));

// ---------------------------------------------------------------------------
// Entries
// ---------------------------------------------------------------------------

export async function listEntries(user, query) {
  const { from, to } = parseDayRange(query);
  const entries = await MoodEntry.find({ user: user._id, date: { $gte: from, $lte: to } })
    .sort({ date: 1 });
  return entries;
}

function assertDay(date) {
  if (!parseDay(date)) throw badRequest('Validation failed', { date: 'date must be a date like 2026-12-05' });
}

function parseEntry(user, body) {
  const { level, feelings = [] } = pickFields(body, ['level', 'feelings']);
  const details = {};

  if (!Number.isInteger(level) || level < MOOD_MIN_LEVEL || level > MOOD_MAX_LEVEL) {
    details.level = `level must be a whole number from ${MOOD_MIN_LEVEL} to ${MOOD_MAX_LEVEL}`;
  }

  const own = user.settings.mood.feelings;
  if (!Array.isArray(feelings) || feelings.some((f) => typeof f !== 'string')) {
    details.feelings = 'feelings must be a list of strings';
  } else if (feelings.length > MAX_FEELINGS_PER_ENTRY) {
    details.feelings = `At most ${MAX_FEELINGS_PER_ENTRY} feelings per day`;
  } else if (feelings.some((f) => !own.includes(f))) {
    details.feelings = `Feelings must be from your list: ${own.join(', ')}`;
  }

  if (Object.keys(details).length > 0) throw badRequest('Validation failed', details);
  return { level, feelings: [...new Set(feelings)] };
}

/**
 * Saves the mood of a day; saving again overwrites it (feelings not sent = none).
 * A past day is fine, a future one is not ("today" in the user's time zone).
 */
export async function saveEntry(user, date, body) {
  assertDay(date);
  const today = localDay(new Date(), user.timezone || FURTHEST_ZONE);
  if (date > today) throw badRequest('Validation failed', { date: 'Mood cannot be set for a future day' });

  const { level, feelings } = parseEntry(user, body);
  return MoodEntry.findOneAndUpdate(
    { user: user._id, date },
    { $set: { level, feelings } },
    { upsert: true, returnDocument: 'after', runValidators: true },
  );
}

export async function deleteEntry(user, date) {
  assertDay(date);
  await MoodEntry.deleteOne({ user: user._id, date });
}

export async function deleteAllEntries(user) {
  await MoodEntry.deleteMany({ user: user._id });
}

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

function parsePeriod(query) {
  if (query.month !== undefined) {
    if (typeof query.month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(query.month)) {
      throw badRequest('Validation failed', { month: 'month must look like 2026-11' });
    }
    const from = `${query.month}-01`;
    const to = addDays(`${addDays(from, 31).slice(0, 7)}-01`, -1); // last day of the month
    return { period: query.month, from, to };
  }
  if (query.year !== undefined) {
    if (typeof query.year !== 'string' || !/^\d{4}$/.test(query.year)) {
      throw badRequest('Validation failed', { year: 'year must look like 2026' });
    }
    return { period: query.year, from: `${query.year}-01-01`, to: `${query.year}-12-31` };
  }
  throw badRequest('Validation failed', { month: 'Send month=YYYY-MM or year=YYYY' });
}

/**
 * Days with a mood record in a row, ending today (or yesterday if today is not logged yet).
 */
async function currentStreak(user, today) {
  const entries = await MoodEntry.find({ user: user._id, date: { $lte: today } })
    .sort({ date: -1 })
    .limit(MAX_STREAK_DAYS)
    .select('date');
  const dates = entries.map((e) => e.date);
  const start = dates[0] === today ? today : addDays(today, -1);
  const missing = dates.findIndex((d, i) => d !== addDays(start, -i));
  return missing === -1 ? dates.length : missing;
}

/**
 * "Lighter with" / "heavier with": for each of the user's calendars (holidays excluded),
 * the average mood on logged days that had an event of the calendar, minus the average
 * on the other logged days. Only when both groups have at least 3 days.
 */
async function moodByCalendar(user, entries, from, to) {
  const calendars = await Calendar.find({ 'members.user': user._id, isHolidays: { $ne: true } })
    .select('name');
  if (calendars.length === 0 || entries.length === 0) return [];

  // Widened by a day on each side: an event late on the 31st UTC can be on the 1st locally.
  const events = await Event.find({
    calendar: { $in: calendars.map((c) => c._id) },
    start: { $lt: parseDay(addDays(to, 2)) },
    end: { $gte: parseDay(addDays(from, -1)) },
  }).select('calendar start end allDay');

  const timeZone = timeZoneOf(user);
  const daysByCalendar = new Map(calendars.map((c) => [String(c._id), new Set()]));
  events.forEach((event) => {
    const { first, last } = eventDays(event, timeZone);
    const clampedFirst = first < from ? from : first;
    const clampedLast = last > to ? to : last;
    const days = daysByCalendar.get(String(event.calendar));
    daysFromTo(clampedFirst, clampedLast).forEach((d) => days.add(d));
  });

  return calendars
    .map((calendar) => {
      const busyDays = daysByCalendar.get(String(calendar._id));
      const withEvents = entries.filter((e) => busyDays.has(e.date)).map((e) => e.level);
      const without = entries.filter((e) => !busyDays.has(e.date)).map((e) => e.level);
      const enough = Math.min(withEvents.length, without.length) >= MIN_DAYS_FOR_DELTA;
      if (!enough) return null;
      return {
        calendar: calendar._id,
        name: calendar.name,
        delta: round1(mean(withEvents) - mean(without)),
        days: withEvents.length,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.delta - a.delta);
}

// The month of the year with the highest average (at least 5 records).
function bestMonth(entries) {
  const byMonth = Object.groupBy(entries, (e) => e.date.slice(0, 7));
  const months = Object.entries(byMonth)
    .filter(([, list]) => list.length >= MIN_ENTRIES_FOR_BEST_MONTH)
    .map(([month, list]) => ({ month, average: average(list.map((e) => e.level)) }))
    .sort((a, b) => b.average - a.average || a.month.localeCompare(b.month));
  return months[0] ?? null;
}

// GET /mood/stats?month=YYYY-MM or ?year=YYYY, computed on the fly.
export async function getStats(user, query) {
  const { period, from, to } = parsePeriod(query);
  const today = todayOf(user);

  const entries = await MoodEntry.find({ user: user._id, date: { $gte: from, $lte: to } })
    .select('date level');
  const levels = entries.map((e) => e.level);
  const distribution = Object.fromEntries(
    [1, 2, 3, 4, 5].map((l) => [l, levels.filter((x) => x === l).length]),
  );

  const stats = {
    period,
    logged: entries.length,
    days: from > today ? 0 : countDays(from, to < today ? to : today),
    average: average(levels),
    distribution,
    byCalendar: await moodByCalendar(user, entries, from, to),
    streak: await currentStreak(user, today),
  };
  if (query.year !== undefined) stats.bestMonth = bestMonth(entries);
  return stats;
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

// Everything the mood tracker knows about the user, as one JSON document.
export async function exportData(user) {
  const [entries, dayNotes] = await Promise.all([
    MoodEntry.find({ user: user._id }).sort({ date: 1 }),
    dayNotesBetween(user._id),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    timezone: timeZoneOf(user),
    feelings: user.settings.mood.feelings,
    entries,
    dayNotes: dayNotes.map((n) => ({
      date: n.date, text: n.text, createdAt: n.createdAt, updatedAt: n.updatedAt,
    })),
  };
}

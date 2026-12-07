import { env } from '../config/env.js';
import { Calendar } from '../models/Calendar.js';
import { Event } from '../models/Event.js';
import { HolidayCache } from '../models/HolidayCache.js';
import { User } from '../models/User.js';
import { inSeries } from '../utils/async.js';
import { endOfUtcDay, parseDay } from '../utils/dates.js';
import { deleteCalendarEventNotes } from './noteService.js';

/*
 * Public holidays from Nager.Date (https://date.nager.at), stored as ordinary
 * all-day events in each user's holidays calendar, so the frontend gets them
 * from GET /events like any other event.
 *
 *   Nager.Date  ->  HolidayCache (Mongo, per country+year)  ->  events of the calendar
 *
 * The API being slow or down must never break the app: every function here
 * returns "nothing yet" instead of throwing, and the next request tries again.
 */

const CACHE_TTL_MS = 30 * 24 * 60 * 60_000; // a year's holidays are re-checked monthly
const COUNTRIES_TTL_MS = 24 * 60 * 60_000;
const PAUSE_AFTER_FAILURE_MS = 10 * 60_000; // API down: don't make every request wait for a timeout
const YEAR_WINDOW = 10; // only years within ±10 of today are synced
const MAX_NAME_LENGTH = 150; // Event.name limit

// In-memory state of this process.
let countries = null; // { codes: Set<string>, fetchedAt: number }
let lastFailureAt = 0;

// Tests: forget the in-memory state between cases.
export function resetHolidayState() {
  countries = null;
  lastFailureAt = 0;
}

/**
 * GET {nagerBaseUrl}{path} -> parsed JSON, or null when the API is unavailable
 * (network error, timeout, 5xx). Any failure pauses further calls for a while.
 */
async function fetchJson(path) {
  if (Date.now() - lastFailureAt < PAUSE_AFTER_FAILURE_MS) return null;

  try {
    const res = await fetch(env.nagerBaseUrl + path, {
      signal: AbortSignal.timeout(env.holidaysTimeoutMs),
      headers: { Accept: 'application/json' },
    });
    if (res.status === 204) return []; // "no holidays" is a valid answer
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    lastFailureAt = Date.now();
    console.warn(`Holidays API unavailable (${path}): ${err.message}`);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Countries
// ---------------------------------------------------------------------------

async function getSupportedCountries() {
  if (countries && Date.now() - countries.fetchedAt < COUNTRIES_TTL_MS) return countries.codes;

  const list = await fetchJson('/AvailableCountries');
  if (!Array.isArray(list)) return countries?.codes ?? null; // stale list, or unknown

  countries = { codes: new Set(list.map((c) => c.countryCode)), fetchedAt: Date.now() };
  return countries.codes;
}

/**
 * Does Nager.Date know this country? When the list can't be loaded right now,
 * answers true: an outage of a third-party API must not block registration.
 */
export async function isCountrySupported(code) {
  const codes = await getSupportedCountries();
  return codes === null || codes.has(code);
}

// ---------------------------------------------------------------------------
// Holidays of a country and year
// ---------------------------------------------------------------------------

// Keeps national holidays only (global: false are regional) and drops duplicates
// (Nager lists some days twice with different types).
function normalize(raw) {
  const seen = new Set();
  const isNew = (h) => {
    const key = `${h.date}|${h.name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };

  return raw
    .filter((h) => h && h.global === true && parseDay(h.date) && typeof h.name === 'string')
    .filter(isNew)
    .map((h) => ({
      date: h.date,
      name: h.name.slice(0, MAX_NAME_LENGTH),
      localName: (typeof h.localName === 'string' && h.localName.trim() ? h.localName : h.name)
        .slice(0, MAX_NAME_LENGTH),
    }));
}

/**
 * Holidays of a country in a year: fresh cache -> API -> stale cache -> null.
 * null means "unknown right now", [] means "this year has no holidays".
 */
async function getHolidays(country, year) {
  const cached = await HolidayCache.findOne({ country, year });
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.holidays;

  const raw = await fetchJson(`/PublicHolidays/${year}/${country}`);
  if (!Array.isArray(raw)) return cached?.holidays ?? null;

  const holidays = normalize(raw);
  try {
    await HolidayCache.updateOne(
      { country, year },
      { $set: { holidays, fetchedAt: new Date() } },
      { upsert: true },
    );
  } catch (err) {
    if (err.code !== 11000) throw err; // a parallel request saved it first: fine
  }
  return holidays;
}

// ---------------------------------------------------------------------------
// Filling a holidays calendar
// ---------------------------------------------------------------------------

function isOnlyDuplicateErrors(err) {
  const errors = err.writeErrors ?? [err];
  return errors.every((e) => (e.code ?? e.err?.code) === 11000);
}

/**
 * Turns the holidays of one year into events of the calendar.
 * Upsert by holidayKey: running it twice (or in parallel) creates nothing new.
 * Returns false when the holidays are unknown right now (the year stays unsynced).
 */
async function syncYear(calendar, country, year) {
  const holidays = await getHolidays(country, year);
  if (holidays === null) return false;

  const ops = holidays.map((h) => {
    const start = parseDay(h.date);
    const holidayKey = `${country}:${h.date}:${h.name}`;
    return {
      updateOne: {
        filter: { calendar: calendar._id, holidayKey },
        update: {
          $setOnInsert: {
            calendar: calendar._id,
            creator: calendar.owner,
            category: 'reminder',
            name: h.localName,
            description: h.localName === h.name ? '' : h.name,
            start,
            end: endOfUtcDay(start),
            allDay: true,
            color: null,
            invitees: [],
            holidayKey,
          },
        },
        upsert: true,
        // Everything is set explicitly above (no "done" on a reminder).
        setDefaultsOnInsert: false,
      },
    };
  });

  if (ops.length > 0) {
    try {
      await Event.bulkWrite(ops, { ordered: false });
    } catch (err) {
      if (!isOnlyDuplicateErrors(err)) throw err;
    }
  }

  // Only if the region was not changed meanwhile.
  await Calendar.updateOne(
    { _id: calendar._id, holidayCountry: country },
    { $addToSet: { holidayYears: year } },
  );
  return true;
}

// Calendars created before holidayCountry existed: take the owner's region.
async function countryOf(calendar) {
  if (calendar.holidayCountry) return calendar.holidayCountry;

  const owner = await User.findById(calendar.owner).select('region');
  const country = owner?.region;
  if (country) {
    await Calendar.updateOne({ _id: calendar._id }, { $set: { holidayCountry: country } });
    calendar.set('holidayCountry', country); // keep the loaded document in step
  }
  return country ?? null;
}

async function ensureCalendarYears(calendar, years) {
  try {
    const country = await countryOf(calendar);
    if (!country) return;

    const now = new Date().getUTCFullYear();
    const done = calendar.holidayYears ?? [];
    const missing = years.filter((y) => Math.abs(y - now) <= YEAR_WINDOW && !done.includes(y));

    // One year after another; once the API fails, the rest waits for the next time.
    let apiDown = false;
    await inSeries(missing, async (year) => {
      if (!apiDown) apiDown = !(await syncYear(calendar, country, year));
    });
  } catch (err) {
    console.error('Holiday sync failed:', err);
  }
}

/**
 * Makes sure the holidays calendars among `calendars` have events for `years`.
 * Called before reading events. Never throws.
 */
export async function ensureHolidays(calendars, years) {
  const targets = calendars.filter((c) => c.isHolidays);
  await Promise.all(targets.map((c) => ensureCalendarYears(c, years)));
}

export function currentAndNextYear() {
  const year = new Date().getUTCFullYear();
  return [year, year + 1];
}

// Years touched by [from, to].
export function yearsBetween(from, to) {
  const years = [];
  for (let y = from.getUTCFullYear(); y <= to.getUTCFullYear(); y += 1) years.push(y);
  return years;
}

/**
 * The user's region changed: the holidays calendar switches country.
 * Old holidays are removed, this and next year are filled for the new country.
 */
export async function switchHolidayCountry(user) {
  const calendar = await Calendar.findOne({
    isHolidays: true,
    members: { $elemMatch: { user: user._id, role: 'owner' } },
  });
  if (!calendar) return;

  await Event.deleteMany({ calendar: calendar._id });
  await deleteCalendarEventNotes(calendar._id);
  calendar.name = `Holidays (${user.region})`;
  calendar.holidayCountry = user.region;
  calendar.holidayYears = [];
  await calendar.save();

  await ensureCalendarYears(calendar, currentAndNextYear());
}

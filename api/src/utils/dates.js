/**
 * Two kinds of dates come from the client:
 *
 * 1. Moments in time (timed events, range queries): ISO 8601 WITH a time zone,
 *    e.g. "2026-12-05T10:00:00+02:00" or "2026-12-05T08:00:00.000Z".
 *    A string without a zone is rejected: the server would have to guess it.
 *
 * 2. Calendar days (all-day events): "YYYY-MM-DD". A "floating" date, the same
 *    day for everyone regardless of time zone. Stored as UTC midnight
 *    (start) and UTC 23:59:59.999 of the last day (end, inclusive).
 */

const DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const DAY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const DAY_MS = 24 * 60 * 60 * 1000;

// Returns a Date, or null if the value is not a valid ISO datetime with a zone.
export function parseDateTime(value) {
  if (typeof value !== 'string' || !DATETIME_REGEX.test(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// "2026-12-05" -> Date 2026-12-05T00:00:00.000Z, or null if invalid (e.g. 2026-02-30).
export function parseDay(value) {
  if (typeof value !== 'string' || !DAY_REGEX.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  // new Date rolls 2026-02-30 over to March 2: reject such dates.
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

// Last millisecond of the UTC day the date falls on.
export function endOfUtcDay(date) {
  const start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return new Date(start + DAY_MS - 1);
}

export function daysBetween(from, to) {
  return (to.getTime() - from.getTime()) / DAY_MS;
}

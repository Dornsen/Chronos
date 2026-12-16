const DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const DAY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const DAY_MS = 24 * 60 * 60 * 1000;

export function parseDateTime(value) {
  if (typeof value !== 'string' || !DATETIME_REGEX.test(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseDay(value) {
  if (typeof value !== 'string' || !DAY_REGEX.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

export function endOfUtcDay(date) {
  const start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return new Date(start + DAY_MS - 1);
}

export function daysBetween(from, to) {
  return (to.getTime() - from.getTime()) / DAY_MS;
}

export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone || timeZone.length > 64) return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

const dayFormatters = new Map();

export function localDay(date, timeZone = 'UTC') {
  if (!dayFormatters.has(timeZone)) {
    dayFormatters.set(timeZone, new Intl.DateTimeFormat('en-US', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    }));
  }
  const parts = Object.fromEntries(
    dayFormatters.get(timeZone).formatToParts(date).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function addDays(day, count) {
  return new Date(parseDay(day).getTime() + count * DAY_MS).toISOString().slice(0, 10);
}

export function countDays(from, to) {
  return Math.max(0, Math.round((parseDay(to) - parseDay(from)) / DAY_MS) + 1);
}

export function daysFromTo(from, to) {
  return Array.from({ length: countDays(from, to) }, (_, i) => addDays(from, i));
}

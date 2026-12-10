// Date helpers. Weeks start on Monday (ISO). Local time zone.

export const MINUTES_IN_DAY = 24 * 60;

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
export const DOW_SHORT = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
export const DOW_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

export function addMinutes(date, n) {
  return new Date(date.getTime() + n * 60000);
}

export function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

// Keeps the day of month where possible: Jan 31 + 1 month = Feb 28.
export function addMonths(date, n) {
  const d = new Date(date.getFullYear(), date.getMonth() + n, 1);
  d.setDate(Math.min(date.getDate(), daysInMonth(d.getFullYear(), d.getMonth())));
  return d;
}

export function addYears(date, n) {
  return addMonths(date, n * 12);
}

export function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function startOfYear(date) {
  return new Date(date.getFullYear(), 0, 1);
}

// Monday of the week.
export function startOfWeek(date) {
  const d = startOfDay(date);
  return addDays(d, -dayOfWeek(d));
}

// 0 = Monday ... 6 = Sunday
export function dayOfWeek(date) {
  return (date.getDay() + 6) % 7;
}

export function isoWeek(date) {
  const t = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - yearStart) / 86400000 + 1) / 7);
}

export function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

const pad = (n) => String(n).padStart(2, '0');

// "2026-11-27" in local time
export function dateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// "2026-11-27" -> local midnight. Returns null for anything invalid.
export function parseDateKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

// "14:05"
export function timeKey(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Local date + "HH:mm" -> Date
export function withTime(date, time) {
  const [h, m] = (time || '00:00').split(':').map(Number);
  const d = new Date(date);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

// ISO 8601 with the local offset, as the API wants: 2026-12-05T10:00:00+02:00
export function toOffsetISO(date) {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return `${dateKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    + `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

export function minutesOfDay(date) {
  return date.getHours() * 60 + date.getMinutes();
}

// Next whole hour from now on the given day (or 09:00 for other days).
export function defaultStartFor(day, now = new Date()) {
  if (sameDay(day, now)) {
    const d = new Date(now);
    d.setMinutes(0, 0, 0);
    d.setHours(Math.min(d.getHours() + 1, 23));
    return d;
  }
  return withTime(day, '09:00');
}

// "nov 16 – 22, 2026" / "nov 30 – dec 6, 2026" / "dec 28, 2026 – jan 3, 2027"
export function formatWeekRange(start) {
  const end = addDays(start, 6);
  const m = (d) => MONTHS[d.getMonth()].slice(0, 3).toLowerCase();
  if (start.getFullYear() !== end.getFullYear()) {
    return `${m(start)} ${start.getDate()}, ${start.getFullYear()} – ${m(end)} ${end.getDate()}, ${end.getFullYear()}`;
  }
  if (start.getMonth() !== end.getMonth()) {
    return `${m(start)} ${start.getDate()} – ${m(end)} ${end.getDate()}, ${end.getFullYear()}`;
  }
  return `${m(start)} ${start.getDate()} – ${end.getDate()}, ${end.getFullYear()}`;
}

// "Thu 19 Nov"
export function formatDayShort(date) {
  return `${DOW_LONG[dayOfWeek(date)].slice(0, 3)} ${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)}`;
}

// "Thursday, 19 November 2026"
export function formatDayLong(date) {
  return `${DOW_LONG[dayOfWeek(date)]}, ${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

// "19 nov"
export function formatDayTiny(date) {
  return `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3).toLowerCase()}`;
}

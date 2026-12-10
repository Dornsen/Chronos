// UI is in English, so dates are always formatted in English
// (not in the browser language). en-GB: "Wed, 1 Oct", 24-hour time.
const LOCALE = 'en-GB';

export function toApiDateTime(local) {
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function dateOptions(event, options) {
  return event.allDay ? { ...options, timeZone: 'UTC' } : options;
}

export function formatEventDate(event) {
  return new Date(event.start).toLocaleDateString(
    LOCALE,
    dateOptions(event, {}),
  );
}

export function formatShortDate(event) {
  return new Date(event.start).toLocaleDateString(
    LOCALE,
    dateOptions(event, { weekday: 'short', day: 'numeric', month: 'short' }),
  );
}

export function formatTimeRange(event) {
  if (event.allDay) return 'All day';

  const time = { hour: '2-digit', minute: '2-digit', hour12: false };
  const start = new Date(event.start);
  const end = new Date(event.end);
  const startText = start.toLocaleTimeString(LOCALE, time);

  if (end.getTime() === start.getTime()) return startText;
  return `${startText}–${end.toLocaleTimeString(LOCALE, time)}`;
}

export function isPast(event) {
  return new Date(event.end) < new Date();
}

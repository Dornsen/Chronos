// localStorage helpers; safe when storage is blocked.

export function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export const KEYS = {
  lastCalendar: 'chronos_last_calendar',
  calendarThemes: 'chronos_calendar_themes',
  appTheme: 'chronos_app_theme',
  hiddenTypes: 'chronos_hidden_types',
  lastView: 'chronos_last_view',
  checkinLater: 'chronos_checkin_later', // day the evening mood card was closed
};

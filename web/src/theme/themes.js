// Theme list + apply helpers. Colors are in styles/tokens.css.
import { KEYS, readJSON, writeJSON } from '../lib/storage';

export const THEMES = [
  {
    id: 'graphite', name: 'Graphite & Blush', dark: true, swatch: ['#1B1A1C', '#F4C8EC', '#D9D6D8'],
  },
  {
    id: 'paper', name: 'Paper & Cobalt', dark: false, swatch: ['#ECE9E3', '#2F3BFF', '#1B1A1C'],
  },
  {
    id: 'uv', name: 'Charcoal & Ultraviolet', dark: true, swatch: ['#18161D', '#A98BFF', '#E4E1EA'],
  },
  {
    id: 'bone', name: 'Bone & Black', dark: false, swatch: ['#F1EEE8', '#141414', '#141414'],
  },
  {
    id: 'speechless', name: 'Speechless', dark: true, swatch: ['#1F1F1F', '#9EB4D3', '#FFFDF4'],
  },
  {
    id: 'mint', name: 'Mint & Lilac', dark: false, swatch: ['#DDEFE8', '#B9A6E8', '#FFFFFF'],
  },
];

export const DEFAULT_THEME = 'graphite';

// null = follow OS (graphite / paper).
export function applyAppTheme(themeId) {
  const root = document.documentElement;
  if (themeId) {
    root.dataset.theme = themeId;
  } else {
    delete root.dataset.theme;
  }
}

// null = follow OS.
export function getAppTheme() {
  return readJSON(KEYS.appTheme, null);
}

export function setAppTheme(themeId) {
  writeJSON(KEYS.appTheme, themeId);
}

// Per-calendar theme, localStorage only (no API field).
export function getCalendarTheme(calendarId) {
  // off via the profile toggle
  if (document.documentElement.dataset.calendarThemes === 'false') return null;
  return readJSON(KEYS.calendarThemes, {})[calendarId] ?? null;
}

export function setCalendarTheme(calendarId, themeId) {
  const all = readJSON(KEYS.calendarThemes, {});
  if (themeId) all[calendarId] = themeId;
  else delete all[calendarId];
  writeJSON(KEYS.calendarThemes, all);
}

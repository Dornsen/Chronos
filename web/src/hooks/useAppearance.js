import { useEffect, useState } from 'react';

import { THEMES, LIGHT_SYSTEM_THEME, DARK_SYSTEM_THEME } from '../utils/themes';
import { applyAppTheme, getAppTheme, setAppTheme } from '../theme/themes';
import '../styles/themes.css';

const STORAGE_KEY = 'chronos.appearance';

const DEFAULTS = {
  theme: DARK_SYSTEM_THEME,
  followSystem: true,
  ownTheme: true,
  blurWeeks: true,
  reduceMotion: false,
};

function load() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    // the theme is shared with the calendar pages: null = "Follow system"
    const appTheme = getAppTheme();
    const theme = THEMES.some((t) => t.id === appTheme) ? appTheme : DEFAULTS.theme;
    return {
      ...DEFAULTS, ...parsed, theme, followSystem: !appTheme,
    };
  } catch {
    return DEFAULTS;
  }
}

// Profile toggles → <html data-*>. Also called once on startup.
function applyFlags(settings) {
  const root = document.documentElement;
  root.dataset.blurWeeks = String(settings.blurWeeks);
  root.dataset.reduceMotion = String(settings.reduceMotion);
  root.dataset.calendarThemes = String(settings.ownTheme);
}

export function applyAppearanceFlags() {
  applyFlags(load());
}

// manageTheme = false: the page manages data-theme and the stored app theme.
export function useAppearance({ manageTheme = true } = {}) {
  const [settings, setSettings] = useState(load);
  const [systemLight, setSystemLight] = useState(
    () => window.matchMedia('(prefers-color-scheme: light)').matches,
  );

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = (e) => setSystemLight(e.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const systemTheme = systemLight ? LIGHT_SYSTEM_THEME : DARK_SYSTEM_THEME;
  const activeTheme = settings.followSystem ? systemTheme : settings.theme;

  useEffect(() => {
    if (manageTheme) applyAppTheme(settings.followSystem ? null : settings.theme);
    applyFlags(settings);
  }, [settings, manageTheme]);

  useEffect(() => {
    try {
      const { theme, followSystem, ...rest } = settings;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(rest));
      if (manageTheme) setAppTheme(followSystem ? null : theme);
    } catch {
      // storage is unavailable: just do not save
    }
  }, [settings, manageTheme]);

  function update(patch) {
    setSettings((prev) => ({ ...prev, ...patch }));
  }

  return { settings, activeTheme, update };
}

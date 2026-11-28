import { useEffect, useState } from "react";

import { THEMES, LIGHT_SYSTEM_THEME } from "../utils/themes";
import "../styles/themes.css";

const STORAGE_KEY = "chronos.appearance";

const DEFAULTS = {
  theme: "graphite-blush",
  followSystem: true,
  ownTheme: true,
  blurWeeks: true,
  reduceMotion: false,
};

function load() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    const theme = THEMES.some((t) => t.id === parsed.theme)
      ? parsed.theme
      : DEFAULTS.theme;
    return { ...DEFAULTS, ...parsed, theme };
  } catch {
    return DEFAULTS;
  }
}

export function useAppearance() {
  const [settings, setSettings] = useState(load);
  const [systemLight, setSystemLight] = useState(
    () => window.matchMedia("(prefers-color-scheme: light)").matches
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = (e) => setSystemLight(e.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const activeTheme =
    settings.followSystem && systemLight ? LIGHT_SYSTEM_THEME : settings.theme;

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = activeTheme;
    root.dataset.blurWeeks = String(settings.blurWeeks);
    root.dataset.reduceMotion = String(settings.reduceMotion);
    root.dataset.calendarThemes = String(settings.ownTheme);
  }, [activeTheme, settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // storage недоступний — просто не зберігаємо
    }
  }, [settings]);

  function update(patch) {
    setSettings((prev) => ({ ...prev, ...patch }));
  }

  return { settings, activeTheme, update };
}
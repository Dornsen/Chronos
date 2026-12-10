import {
  useCallback, useEffect, useRef, useState,
} from 'react';

import { deleteMood, getMood, saveMood } from '../api/mood';
import { getNotes } from '../api/notes';
import { useAuth } from '../context/AuthContext';
import { moodSettings } from '../lib/mood';

// Записи настрою за період [from, to] (ключі "YYYY-MM-DD", обидва включно)
// + дні, де є нотатки (для куточків у сітці місяця).
// enabled = false → нічого не вантажимо.
export function useMoodRange(from, to, { enabled = true, notes = true } = {}) {
  const { token, user } = useAuth();
  const moodOn = moodSettings(user).enabled;
  const [entries, setEntries] = useState(() => new Map());
  const [noteDates, setNoteDates] = useState(() => new Set());
  const [loaded, setLoaded] = useState(false);
  const request = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled || !from || !to) return;
    request.current += 1;
    const id = request.current;
    const [mood, dates] = await Promise.all([
      moodOn ? getMood(token, from, to).catch(() => ({ entries: [] })) : { entries: [] },
      notes ? getNotes(token, { from, to, fields: 'date' }).catch(() => ({ dates: [] })) : { dates: [] },
    ]);
    if (id !== request.current) return;
    setEntries(new Map(mood.entries.map((e) => [e.date, e])));
    setNoteDates(new Set(dates.dates));
    setLoaded(true);
  }, [token, from, to, enabled, notes, moodOn]);

  useEffect(() => {
    reload();
  }, [reload]);

  const save = useCallback(async (date, level, feelings = []) => {
    const data = await saveMood(token, date, { level, feelings });
    setEntries((prev) => new Map(prev).set(date, data.entry));
    return data.entry;
  }, [token]);

  const remove = useCallback(async (date) => {
    await deleteMood(token, date);
    setEntries((prev) => {
      const next = new Map(prev);
      next.delete(date);
      return next;
    });
  }, [token]);

  return {
    entries, noteDates, loaded, reload, save, remove,
  };
}

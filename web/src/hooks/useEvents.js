import {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import { getEvents } from '../api/events';
import { useAuth } from '../context/AuthContext';
import { useLive } from './useLive';
import { addDays, toOffsetISO } from '../lib/dates';
import { normalizeEvent } from '../lib/events';

const REFRESH_MS = 30000;

// Events in [from, to). Refetch on range / calendar change, window focus and every 30 s.
// calendarIds = null → wait.
//
// includeInvited: don't send `calendars`. The API then also returns events of
// other people's calendars that I was invited to (but not declined ones).
export function useEvents(from, to, calendarIds, { includeInvited = false } = {}) {
  const { token } = useAuth();
  const [events, setEvents] = useState([]);
  const [error, setError] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const requestId = useRef(0);

  const fromMs = from.getTime();
  const toMs = to.getTime();
  const idsKey = calendarIds ? calendarIds.join(',') : null;

  const reload = useCallback(async () => {
    if (idsKey === null) return;
    requestId.current += 1;
    const id = requestId.current;
    try {
      // ±1 day: all-day dates are floating; views filter by day.
      const list = idsKey || includeInvited
        ? (await getEvents(token, {
          from: toOffsetISO(addDays(new Date(fromMs), -1)),
          to: toOffsetISO(addDays(new Date(toMs), 1)),
          calendars: includeInvited ? undefined : idsKey,
        })).events
        : [];
      if (id !== requestId.current) return;
      setEvents(list);
      setError(null);
    } catch (err) {
      if (id !== requestId.current) return;
      setError(err);
    } finally {
      if (id === requestId.current) setLoaded(true);
    }
  }, [token, fromMs, toMs, idsKey, includeInvited]);

  useEffect(() => {
    reload();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') reload();
    }, REFRESH_MS);
    window.addEventListener('focus', reload);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', reload);
    };
  }, [reload]);

  // Changes by other users show up at once, without a page reload
  useLive(reload, idsKey !== null);

  const normalized = useMemo(() => events.map(normalizeEvent), [events]);

  return {
    events: normalized, error, loaded, reload,
  };
}

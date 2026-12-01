import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchEvents } from "../api/calendar";
import { addDays } from "../lib/dates";
import { normalizeEvent } from "../lib/events";

const REFRESH_MS = 30000;

// Events in [from, to). Refetch on range / calendar change, window focus and every 30 s.
// calendarIds = null → wait.
export function useEvents(from, to, calendarIds) {
  const [events, setEvents] = useState([]);
  const [error, setError] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const requestId = useRef(0);

  const fromMs = from.getTime();
  const toMs = to.getTime();
  const idsKey = calendarIds ? calendarIds.join(",") : null;

  const reload = useCallback(async () => {
    if (idsKey === null) return;
    const id = ++requestId.current;
    try {
      // ±1 day: all-day dates are floating; views filter by day.
      const list = await fetchEvents({
        from: addDays(new Date(fromMs), -1),
        to: addDays(new Date(toMs), 1),
        calendarIds: idsKey ? idsKey.split(",") : [],
      });
      if (id !== requestId.current) return;
      setEvents(list);
      setError(null);
    } catch (err) {
      if (id !== requestId.current) return;
      setError(err);
    } finally {
      if (id === requestId.current) setLoaded(true);
    }
  }, [fromMs, toMs, idsKey]);

  useEffect(() => {
    reload();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, REFRESH_MS);
    window.addEventListener("focus", reload);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", reload);
    };
  }, [reload]);

  const normalized = useMemo(() => events.map(normalizeEvent), [events]);

  return { events: normalized, error, loaded, reload };
}

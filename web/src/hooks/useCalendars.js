import { useCallback, useEffect, useState } from "react";

import { createCalendar, getCalendars } from "../api/calendars";
import { useAuth } from "../context/AuthContext";

export function useCalendars() {
  const { token } = useAuth();

  const [calendars, setCalendars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await getCalendars(token);
      setCalendars(data.calendars);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function create(body) {
    const data = await createCalendar(token, body);
    setCalendars((prev) => [...prev, data.calendar]);
    return data.calendar;
  }

  return { calendars, loading, error, reload: load, create };
}
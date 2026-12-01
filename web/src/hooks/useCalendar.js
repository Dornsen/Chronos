import { useEffect, useState } from "react";

import {
  deleteCalendar,
  getCalendar,
  updateCalendar,
  updateMyCalendarSettings,
} from "../api/calendars";
import { useAuth } from "../context/AuthContext";
import { useTransitionNavigate } from "./useTransitionNavigate";


export function useCalendar(id, { onChanged } = {}) {
  const { token } = useAuth();
  const navigate = useTransitionNavigate();

  const [calendar, setCalendar] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
 
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let cancelled = false;

    setCalendar(null);
    setLoading(true);
    setError("");
    setActionError("");

    getCalendar(token, id)
      .then((data) => {
        if (!cancelled) setCalendar(data.calendar);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, id]);

  async function update(body) {
    const data = await updateCalendar(token, id, body);
    setCalendar(data.calendar);
    onChanged?.();
  }


  async function updateMine(body) {
    const data = await updateMyCalendarSettings(token, id, body);
    setCalendar(data.calendar);
    onChanged?.();
  }

  async function runAction(action) {
    setActionError("");

    try {
      await action();
    } catch (err) {
      setActionError(err.message);
    }
  }

  function toggleHidden() {
    return runAction(() => updateMine({ hidden: !calendar.hidden }));
  }


  function setMyColor(color) {
    return runAction(() => updateMine({ eventColor: color || null }));
  }

  async function handleDelete() {
    if (!window.confirm("Delete this calendar and all its events?")) return;

    await runAction(async () => {
      await deleteCalendar(token, id);
      onChanged?.();
      navigate("/calendars");
    });
  }

  return {
    calendar,
    loading,
    error,
    update,
    toggleHidden,
    setMyColor,
    handleDelete,
    actionError,
  };
}
import { useEffect, useRef, useState } from "react";

import {
  addCalendarMember,
  changeCalendarMemberRole,
  deleteCalendar,
  getCalendar,
  removeCalendarMember,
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
  const [memberError, setMemberError] = useState("");
  // Збільшуємо, щоб перезавантажити календар (напр. після зміни регіону)
  const [version, setVersion] = useState(0);
  const loadedId = useRef(null);

  useEffect(() => {
    let cancelled = false;

    // Повторне завантаження того ж календаря не ховає сторінку
    const sameCalendar = loadedId.current === id;
    loadedId.current = id;
    if (!sameCalendar) setCalendar(null);
    setLoading(!sameCalendar);
    setError("");
    setActionError("");
    setMemberError("");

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
  }, [token, id, version]);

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

  // --- sharing ---

  async function runMemberAction(action) {
    setMemberError("");

    try {
      await action();
    } catch (err) {
      setMemberError(err.message);
    }
  }


  async function invite({ email, role }) {
    setMemberError("");

    const data = await addCalendarMember(token, id, {
      email: email.trim(),
      role,
    });
    setCalendar(data.calendar);
    onChanged?.();

    return data; // { calendar, emailSent }
  }

  function changeMemberRole(userId, role) {
    return runMemberAction(async () => {
      const data = await changeCalendarMemberRole(token, id, userId, role);
      setCalendar(data.calendar);
      onChanged?.();
    });
  }

  async function removeMember(userId) {
    if (!window.confirm("Remove this person from the calendar?")) return;

    await runMemberAction(async () => {
      const data = await removeCalendarMember(token, id, userId);
      setCalendar(data.calendar);
      onChanged?.();
    });
  }

  async function leave() {
    if (!window.confirm("Leave this calendar? You will lose access to it.")) {
      return;
    }

    await runMemberAction(async () => {
      await removeCalendarMember(token, id, "me");
      onChanged?.();
      navigate("/calendars");
    });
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

  function reload() {
    setVersion((v) => v + 1);
  }

  return {
    calendar,
    reload,
    loading,
    error,
    update,
    toggleHidden,
    setMyColor,
    handleDelete,
    actionError,
    invite,
    changeMemberRole,
    removeMember,
    leave,
    memberError,
  };
}
import { useCallback, useEffect, useState } from 'react';

import {
  createNote, deleteNote, getNotes, updateNote,
} from '../api/notes';
import { useAuth } from '../context/AuthContext';

// Notes of the day page: for the day, for its events and for the calendars of those events.
export function useDayNotes(dayKey, calendarIds) {
  const { token } = useAuth();
  const [notes, setNotes] = useState([]); // day + events
  const [calendarNotes, setCalendarNotes] = useState([]);
  const [error, setError] = useState('');
  const idsKey = calendarIds.join(',');

  const load = useCallback(async () => {
    try {
      const data = await getNotes(token, { from: dayKey, to: dayKey });
      setNotes(data.notes);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [token, dayKey]);

  const loadCalendars = useCallback(async () => {
    const ids = idsKey ? idsKey.split(',') : [];
    const lists = await Promise.all(
      ids.map((id) => getNotes(token, { calendar: id }).then((d) => d.notes).catch(() => [])),
    );
    setCalendarNotes(lists.flat());
  }, [token, idsKey]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadCalendars(); }, [loadCalendars]);

  async function add(body) {
    const { note } = await createNote(token, body);
    if (note.target === 'calendar') setCalendarNotes((prev) => [...prev, note]);
    else setNotes((prev) => [...prev, note]);
  }

  async function edit(note, text) {
    const { note: saved } = await updateNote(token, note._id, text);
    const swap = (list) => list.map((n) => (n._id === saved._id ? { ...n, ...saved } : n));
    setNotes(swap);
    setCalendarNotes(swap);
  }

  async function remove(note) {
    await deleteNote(token, note._id);
    const drop = (list) => list.filter((n) => n._id !== note._id);
    setNotes(drop);
    setCalendarNotes(drop);
  }

  return {
    notes, calendarNotes, error, add, edit, remove, reload: load,
  };
}

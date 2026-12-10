import { useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { getEvent } from '../../api/events';
import { useAuth } from '../../context/AuthContext';
import { dateKey } from '../../lib/dates';
import { KEYS, readJSON } from '../../lib/storage';

// /events/:id[/edit] → the event's calendar on its date, with preview / edit open.
export default function EventRedirect({ edit = false }) {
  const { id } = useParams();
  const { token } = useAuth();
  const [target, setTarget] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getEvent(token, id)
      .then(({ event }) => {
        if (cancelled) return;
        // An invitee isn't a member of the calendar → open "all" (it includes invited events).
        const ownId = typeof event.calendar === 'object' ? event.calendar._id : event.calendar;
        const calendarId = event.myInvitation ? 'all' : ownId;
        // all-day = floating date, timed = local time
        const day = event.allDay ? event.start.slice(0, 10) : dateKey(new Date(event.start));
        const view = readJSON(KEYS.lastView, 'month');
        const params = new URLSearchParams({ date: day, event: id });
        if (edit) params.set('edit', '1');
        setTarget(`/calendar/${calendarId}/${view}?${params}`);
      })
      .catch(() => !cancelled && setTarget('/'));
    return () => { cancelled = true; };
  }, [token, id, edit]);

  return target ? <Navigate to={target} replace /> : null;
}

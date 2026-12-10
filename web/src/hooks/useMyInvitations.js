import { useCallback, useEffect, useState } from 'react';

import { getEvents, respondToInvitation } from '../api/events';
import { useAuth } from '../context/AuthContext';
import { addDays, toOffsetISO } from '../lib/dates';

const DAYS_AHEAD = 365;

// Upcoming events I was invited to and haven't answered yet.
// GET /events without `calendars` also returns such events (declined ones are hidden).
export function useMyInvitations() {
  const { token } = useAuth();
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const from = new Date();
      const data = await getEvents(token, {
        from: toOffsetISO(from),
        to: toOffsetISO(addDays(from, DAYS_AHEAD)),
      });
      setInvitations(
        data.events.filter((e) => e.myInvitation?.status === 'pending'),
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function answer(eventId, status) {
    setBusyId(eventId);
    setError('');

    try {
      await respondToInvitation(token, eventId, status);
      setInvitations((prev) => prev.filter((e) => e._id !== eventId));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return {
    invitations, loading, error, busyId, answer, reload: load,
  };
}

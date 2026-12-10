import { useState } from 'react';

import { inviteToEvent, revokeInvitation } from '../api/events';
import { useAuth } from '../context/AuthContext';

export function useEventInvitees(event, { onChanged } = {}) {
  const { token } = useAuth();
  const [invitees, setInvitees] = useState(event?.invitees ?? []);
  const [error, setError] = useState('');

  async function add(email) {
    setError('');
    const data = await inviteToEvent(token, event._id, email);
    setInvitees(data.event.invitees);
    onChanged?.(data.event);
    return data; // { event, emailSent }
  }

  async function revoke(email) {
    setError('');
    try {
      const data = await revokeInvitation(token, event._id, email);
      setInvitees(data.event.invitees);
      onChanged?.(data.event);
    } catch (err) {
      setError(err.message);
    }
  }

  return {
    invitees, add, revoke, error,
  };
}

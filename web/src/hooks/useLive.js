import { useEffect, useRef } from 'react';

import { useAuth } from '../context/AuthContext';
import { subscribeLive } from '../lib/live';

// Calls onChange when someone changes calendars or events (see lib/live.js).
export function useLive(onChange, enabled = true) {
  const { token } = useAuth();
  const ref = useRef(onChange);
  ref.current = onChange;

  useEffect(() => {
    if (!enabled || !token) return undefined;
    return subscribeLive(token, () => ref.current());
  }, [token, enabled]);
}

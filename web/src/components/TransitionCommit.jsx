import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { transitionCommitted } from '../lib/transitions';

// Tells lib/transitions.js the new route has rendered.
export default function TransitionCommit() {
  const location = useLocation();
  useLayoutEffect(() => {
    transitionCommitted();
  }, [location.key]);
  return null;
}

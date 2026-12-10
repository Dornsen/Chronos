import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { withTransition } from '../lib/transitions';

export function useTransitionNavigate() {
  const navigate = useNavigate();
  return useCallback((to, options) => withTransition('page', () => navigate(to, options)), [navigate]);
}

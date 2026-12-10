import { Outlet, useLocation, useNavigate } from 'react-router-dom';

import AppHeader from './AppHeader';
import Grain from './Grain';
import { useHotkeys } from '../hooks/useHotkeys';

export default function AppLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // "n" opens a new event from any page (not needed on /events/new itself)
  useHotkeys({ n: () => navigate('/events/new') }, pathname !== '/events/new');

  return (
    <div className="app app--form">
      <Grain />
      <AppHeader />
      <Outlet />
    </div>
  );
}

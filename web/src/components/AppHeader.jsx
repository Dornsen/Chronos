import { useCallback, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';

import '../styles/app-header.css';
import Enso from './Enso';
import ProfilePanel from './ProfilePanel';
import { SearchBox } from './calendar/HeaderParts';
import { useAuth } from '../context/AuthContext';
import { useAppearance } from '../hooks/useAppearance';
import { getInitials } from '../utils/calendars';

export default function AppHeader() {
  const { user, logout } = useAuth();
  const appearance = useAppearance();
  const [panelOpen, setPanelOpen] = useState(false);

  const closePanel = useCallback(() => setPanelOpen(false), []);

  return (
    <header className="app-header">
      <Link className="app-header__logo" to="/">
        <Enso size={18} className="app-header__enso" />
        chronos/
      </Link>

      <SearchBox />

      <NavLink className="btn btn--accent btn--new app-header__new" to="/events/new" end aria-label="New event">
        <span aria-hidden="true">+</span>
        <span className="btn__label" aria-hidden="true">new event</span>
      </NavLink>

      <div className="app-header__user">
        <button
          className="account__trigger app-header__menu-button"
          type="button"
          aria-label="Open profile"
          aria-haspopup="dialog"
          aria-expanded={panelOpen}
          onClick={() => setPanelOpen(true)}
        >
          <span className="avatar">{user ? getInitials(user.name) : ''}</span>
          <span className="account__burger" aria-hidden="true">≡</span>
        </button>

        {panelOpen && (
          <ProfilePanel
            user={user}
            appearance={appearance}
            onClose={closePanel}
            onLogout={logout}
          />
        )}
      </div>
    </header>
  );
}

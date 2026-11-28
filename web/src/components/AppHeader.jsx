import { useCallback, useState } from "react";
import { Link, NavLink } from "react-router-dom";

import "../styles/app-header.css";
import ProfilePanel from "./ProfilePanel";
import { useAuth } from "../context/AuthContext";
import { useAppearance } from "../hooks/useAppearance";

export default function AppHeader({ query, onQueryChange, onSearchFocus }) {
  const { user, logout } = useAuth();
  const appearance = useAppearance();
  const [panelOpen, setPanelOpen] = useState(false);

  const closePanel = useCallback(() => setPanelOpen(false), []);

  return (
    <header className="app-header">
      <Link className="app-header__logo" to="/">
        chronos/
      </Link>

      <nav className="app-header__nav" aria-label="Calendar view">
        <NavLink className="app-header__nav-link" to="/week">
          Week
        </NavLink>
        <NavLink className="app-header__nav-link" to="/month">
          Month
        </NavLink>
        <NavLink className="app-header__nav-link" to="/year">
          Year
        </NavLink>
      </nav>

      <div className="app-header__search">
        <input
          className="app-header__search-input"
          type="search"
          placeholder="Search events"
          aria-label="Search events"
          autoComplete="off"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onFocus={onSearchFocus}
        />
        <kbd className="app-header__search-hint" aria-hidden="true">
          /
        </kbd>
      </div>

      <Link className="button app-header__new" to="/events/new">
        + New event
      </Link>

      <div className="app-header__user">
        <button
          className="app-header__menu-button"
          type="button"
          aria-label="Open profile"
          aria-haspopup="dialog"
          aria-expanded={panelOpen}
          onClick={() => setPanelOpen(true)}
        >
          ≡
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
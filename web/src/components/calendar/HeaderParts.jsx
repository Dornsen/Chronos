import { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useDismiss } from '../../hooks/useDismiss';
import { DEFAULT_THEME } from '../../theme/themes';
import { useAppearance } from '../../hooks/useAppearance';
import ProfilePanel from '../ProfilePanel';
import Enso from '../Enso';
import { useEventSearch } from '../../hooks/useEventSearch';
import SearchOverlay from '../SearchOverlay';

export const ALL_ID = 'all';

export function calendarPath(calendarId, view, date) {
  return `/calendar/${calendarId}/${view || 'month'}${date ? `?date=${date}` : ''}`;
}

// chronos/ → home, ▾ → calendar switcher.
export function CalendarSwitcher({
  calendars, currentId, view, dateParam,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, close, open);

  const current = currentId === ALL_ID ? { name: 'all' } : calendars.find((c) => c._id === currentId);
  const items = [{ _id: ALL_ID, name: 'All', color: null }, ...calendars];

  return (
    <div className="switcher" ref={ref}>
      <Link
        to="/"
        className="switcher__home"
        aria-label="chronos, all calendars"
      >
        <Enso size={14} className="switcher__enso" />
        chronos/
      </Link>
      <button
        type="button"
        className="switcher__btn"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {(current?.name || '…').toLowerCase()}
        <span aria-hidden="true" className="switcher__caret">▾</span>
        <span className="sr-only">, switch calendar</span>
      </button>
      {open && (
        <ul className="menu switcher__menu">
          {items.map((c) => (
            <li key={c._id}>
              <Link
                to={calendarPath(c._id, view, dateParam)}
                className={`menu__item ${c._id === currentId ? 'is-current' : ''}`}
                aria-current={c._id === currentId ? 'page' : undefined}
                onClick={close}
              >
                <span
                  aria-hidden="true"
                  className="menu__swatch"
                  style={{ background: c.color || 'var(--c-accent)' }}
                />
                {c.name}
                {c.hidden && <span className="menu__hint">hidden</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Header search field (icon button on phones) + shared SearchOverlay.
export function SearchBox({ placeholder = 'search events' }) {
  const search = useEventSearch();
  return (
    <>
      <div role="search" className="hsearch">
        <label className="sr-only" htmlFor="header-search">Search events</label>
        <svg viewBox="0 0 16 16" aria-hidden="true" className="hsearch__icon">
          <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <input
          id="header-search"
          type="search"
          className="hsearch__input"
          placeholder={placeholder}
          autoComplete="off"
          value={search.query}
          onChange={(e) => {
            search.setQuery(e.target.value);
            search.openSearch();
          }}
          onFocus={search.openSearch}
          aria-keyshortcuts="/"
        />
        <kbd className="hsearch__kbd" aria-hidden="true">/</kbd>
      </div>
      <button type="button" className="hsearch-btn" onClick={search.openSearch} aria-label="Search events" aria-keyshortcuts="/">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
      {search.isOpen && <SearchOverlay search={search} />}
    </>
  );
}

// Avatar + ≡ → ProfilePanel. Theme picks go through onTheme
// (app theme on home, calendar theme inside a calendar).
export function AccountMenu({ themeId, onTheme, themeLabel = 'App theme' }) {
  const { user, logout } = useAuth();
  const base = useAppearance({ manageTheme: false });
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  const appearance = {
    settings: { ...base.settings, followSystem: !themeId },
    activeTheme: themeId,
    update(patch) {
      const { theme, followSystem, ...rest } = patch;
      if (theme) onTheme(theme);
      else if (followSystem === true) onTheme(null);
      else if (followSystem === false && !themeId) onTheme(DEFAULT_THEME);
      if (Object.keys(rest).length) base.update(rest);
    },
  };

  return (
    <div className="account">
      <button
        type="button"
        className="account__trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Open profile: ${user?.name || ''}`}
        onClick={() => setOpen(true)}
      >
        <span className="avatar">{initials(user?.name)}</span>
        <span className="account__burger" aria-hidden="true">≡</span>
      </button>
      {open && (
        <ProfilePanel
          user={user}
          appearance={appearance}
          onClose={close}
          onLogout={logout}
          themeTitle={themeLabel}
        />
      )}
    </div>
  );
}

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase())
    .join('') || '?';
}

import {
  useCallback, useEffect, useRef, useState,
} from 'react';
import { Link } from 'react-router-dom';

import '../styles/profile-panel.css';
import ProfileInvitations from './ProfileInvitations';
import { THEMES } from '../utils/themes';
import { getInitials } from '../utils/calendars';

const LINKS = [
  { label: 'My calendars', to: '/calendars' },
  { label: 'Settings', to: '/settings' },
  { label: 'Mood', to: '/settings/mood' },
  { label: 'Keyboard shortcuts', to: '/shortcuts' },
];

const TOGGLES = [
  {
    key: 'followSystem',
    title: 'Follow system light / dark',
    hint: 'Light mode uses Paper & Cobalt',
  },
  {
    key: 'ownTheme',
    title: 'Calendars use their own theme',
    hint: 'Opening Study repaints the app',
  },
  {
    key: 'blurWeeks',
    title: 'Blur weeks out of focus',
    hint: 'Only big numbers blur, never text',
  },
  {
    key: 'reduceMotion',
    title: 'Reduce motion',
    hint: 'Also follows your OS setting',
  },
];

export default function ProfilePanel({
  user, appearance, onClose, onLogout, themeTitle = 'App theme',
}) {
  const { settings, activeTheme, update } = appearance;

  // Unmount after the exit animation.
  const [closing, setClosing] = useState(false);
  const timer = useRef(null);
  const requestClose = useCallback(() => {
    if (timer.current) return;
    setClosing(true);
    timer.current = setTimeout(onClose, 220);
  }, [onClose]);
  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') requestClose();
    }
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [requestClose]);

  return (
    <div className={`profile-panel${closing ? ' is-closing' : ''}`}>
      {/* a click on the backdrop is for the mouse; from the keyboard Esc and the × button close it */}
      <div className="profile-panel__backdrop" role="presentation" onClick={requestClose} />

      <aside
        className="profile-panel__drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Profile"
      >
        <header className="profile-panel__header">
          <span className="profile-panel__avatar" aria-hidden="true">
            {user ? getInitials(user.name) : ''}
          </span>

          <div className="profile-panel__identity">
            <span className="profile-panel__name">{user?.name}</span>
            <span className="profile-panel__email">{user?.email}</span>
          </div>

          <button
            className="profile-panel__close"
            type="button"
            aria-label="Close"
            onClick={requestClose}
            // focus moves into the opened panel (dialog)
            autoFocus
          >
            ×
          </button>
        </header>

        <nav className="profile-panel__links" aria-label="Profile">
          {LINKS.map((link) => (
            <Link
              key={link.to}
              className="profile-panel__link"
              to={link.to}
              onClick={onClose}
            >
              <span>{link.label}</span>
              <span aria-hidden="true">→</span>
            </Link>
          ))}
        </nav>

        <ProfileInvitations onNavigate={onClose} />

        <section className="profile-panel__section">
          <p className="profile-panel__eyebrow">Appearance</p>
          <h2 className="profile-panel__subtitle">{themeTitle}</h2>

          <div className="theme-grid">
            {THEMES.map((theme) => (
              <button
                key={theme.id}
                className="theme-card"
                type="button"
                aria-pressed={theme.id === activeTheme}
                onClick={() => update({ theme: theme.id, followSystem: false })}
                style={{
                  '--card-bg': theme.card,
                  '--card-box': theme.box,
                  '--card-box-text': theme.boxText,
                  '--card-line': theme.line,
                }}
              >
                <span className="theme-card__preview" aria-hidden="true">
                  <span className="theme-card__box">47</span>
                  <span className="theme-card__lines">
                    <i />
                    <i />
                  </span>
                </span>
                <span className="theme-card__name">{theme.name}</span>
              </button>
            ))}
          </div>

          <ul className="toggle-list">
            {TOGGLES.map((toggle) => (
              <li className="toggle" key={toggle.key}>
                <div className="toggle__text">
                  <span className="toggle__title">{toggle.title}</span>
                  <span className="toggle__hint">{toggle.hint}</span>
                </div>
                <button
                  className="switch"
                  type="button"
                  role="switch"
                  aria-checked={settings[toggle.key]}
                  aria-label={toggle.title}
                  onClick={() => update({ [toggle.key]: !settings[toggle.key] })}
                >
                  <span className="switch__knob" />
                </button>
              </li>
            ))}
          </ul>
        </section>

        <footer className="profile-panel__footer">
          <button
            className="profile-panel__signout"
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
          >
            Sign out
          </button>
        </footer>
      </aside>
    </div>
  );
}

import { Link } from 'react-router-dom';

import '../styles/settings.css';
import '../styles/shortcuts.css';

// Keyboard shortcuts. They work when the focus is not in a text field and without Ctrl / Cmd / Alt.
const GROUPS = [
  {
    title: 'anywhere',
    keys: [
      [['n'], 'new event'],
      [['/'], 'search events'],
      [['Esc'], 'close popover or search'],
    ],
  },
  {
    title: 'in a calendar',
    keys: [
      [['←', 'k'], 'previous week, month or year'],
      [['→', 'j'], 'next week, month or year'],
      [['t'], 'jump to today'],
      [['w'], 'week view'],
      [['m'], 'month view'],
      [['y'], 'year view'],
    ],
  },
  {
    title: 'in search',
    keys: [
      [['↑', '↓'], 'move through results'],
      [['Enter'], 'open event'],
    ],
  },
];

export default function Shortcuts() {
  return (
    <main className="settings keys-page" aria-labelledby="keys-title">
      <header className="settings__header">
        <Link to="/settings">← Settings</Link>
        <h1 className="settings__title" id="keys-title">Shortcuts</h1>
      </header>

      {GROUPS.map((g) => (
        <section key={g.title} className="keys" aria-label={g.title}>
          <h2 className="keys__title">{g.title}</h2>
          <dl className="keys__list">
            {g.keys.map(([combo, what]) => (
              <div key={what} className="keys__row">
                <dt className="keys__combo">
                  {combo.map((k, i) => (
                    <span key={k}>
                      {i > 0 && <span className="keys__or">or</span>}
                      <kbd className="keys__kbd">{k}</kbd>
                    </span>
                  ))}
                </dt>
                <dd className="keys__what">{what}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </main>
  );
}

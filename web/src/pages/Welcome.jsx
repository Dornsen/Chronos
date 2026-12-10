import { Link } from 'react-router-dom';

import '../styles/welcome.css';
import Enso from '../components/Enso';
import Grain from '../components/Grain';
import {
  addDays, isoWeek, sameDay, startOfWeek,
} from '../lib/dates';

// Головна для незалогінених: що це + вхід / реєстрація
// Візерунок подій (індекс кольору на день) — лише декорація
const PATTERN = [
  [0, 0, 1, 0, 0, 0, 0],
  [1, 0, 0, 2, 0, 0, 0],
  [0, 1, 3, 0, 2, 0, 0],
  [0, 0, 0, 1, 0, 2, 0],
  [0, 0, 0, 0, 0, 0, 0],
];
const DOW = [['mo', 'm'], ['tu', 't'], ['we', 'w'], ['th', 't'], ['fr', 'f'], ['sa', 's'], ['su', 's']];
const COLORS = ['', 'var(--cal-1)', 'var(--cal-2)', 'var(--cal-3)'];

export default function Welcome() {
  // Міні-місяць навколо поточного тижня
  const now = new Date();
  const weeks = PATTERN.map((days, r) => {
    const monday = addDays(startOfWeek(now), (r - 2) * 7);
    return {
      n: isoWeek(monday), monday, days, dist: Math.abs(r - 2),
    };
  });

  return (
    <main className="welcome">
      <Grain />
      <header className="welcome__top">
        <Link to="/" className="welcome__logo" aria-current="page">
          <Enso size={18} className="welcome__enso" />
          chronos/
        </Link>
        <Link to="/login" className="welcome__signin">sign in</Link>
      </header>

      <div className="welcome__now" aria-hidden="true">
        n
        <Enso className="welcome__now-o" />
        w
      </div>

      <section className="welcome__main">
        <h1 className="welcome__title">
          <span className="welcome__plate">Time,</span>
          <br />
          in focus.
        </h1>
        <p className="welcome__sub">Shared calendars where this week is sharp and everything else waits, softly blurred.</p>
        <div className="welcome__actions">
          <Link to="/register" className="button welcome__btn">create account</Link>
          <Link to="/login" className="button button--secondary welcome__btn">sign in</Link>
        </div>
      </section>

      <figure className="welcome__weeks" aria-hidden="true">
        <div className="wweek wweek--head">
          <span />
          {DOW.map(([key, letter]) => <span key={key}>{letter}</span>)}
        </div>
        {weeks.map((w) => (
          <div key={w.n} className={`wweek ${w.dist ? '' : 'is-now'}`} style={{ '--dist': w.dist }}>
            <span className="wweek__n">{w.n}</span>
            {w.days.map((c, i) => (
              <span key={DOW[i][0]} className="wweek__day">
                {(() => {
                  const day = addDays(w.monday, i);
                  return sameDay(day, now)
                    ? <b className="wweek__today">{day.getDate()}</b>
                    : <span>{day.getDate()}</span>;
                })()}
                {c > 0 && <i style={{ background: COLORS[c] }} />}
              </span>
            ))}
          </div>
        ))}
      </figure>

      <ul className="welcome__tags">
        <li>calendars as folders</li>
        <li>shared with roles</li>
        <li>holidays by region</li>
        <li>reminders by email</li>
        <li>mood</li>
      </ul>
    </main>
  );
}

import { useMemo, useState } from 'react';
import {
  addDays, dateKey, daysInMonth, isoWeek, MONTHS, parseDateKey, sameDay, startOfWeek,
} from '../../lib/dates';
import { eventColor, groupByDay } from '../../lib/events';

const DOW = [['mo', 'm'], ['tu', 't'], ['we', 'w'], ['th', 't'], ['fr', 'f'], ['sa', 's'], ['su', 's']];

// 12 mini months. Bar under a day = has events (color of the first one).
// Month name → month view, day → week view. compact (phones): one card per month.
export default function YearView({
  date, events, now, onOpenMonth, onOpenDay, compact = false,
}) {
  const year = date.getFullYear();
  const byDay = useMemo(() => groupByDay(events), [events]);
  const defaultFocus = now.getFullYear() === year ? now.getMonth() : -1;
  const [hover, setHover] = useState(null);
  const focus = hover ?? defaultFocus;

  const counts = useMemo(() => {
    const c = Array(12).fill(0);
    for (const ev of events) {
      if (ev.startsAt.getFullYear() === year) c[ev.startsAt.getMonth()] += 1;
    }
    return c;
  }, [events, year]);
  const total = counts.reduce((a, b) => a + b, 0);
  const busiest = total ? counts.indexOf(Math.max(...counts)) : -1;

  function onGridClick(e) {
    const key = e.target.closest('[data-day]')?.dataset.day;
    if (key) onOpenDay(parseDateKey(key));
  }

  const stats = (
    <div className="year__stats">
      <div className="stat">
        <div className="stat__num">{total}</div>
        <div className="stat__label">events this year</div>
      </div>
      {!compact && busiest >= 0 && (
        <div className="stat">
          <div className="stat__num"><span className="plate">{MONTHS[busiest].slice(0, 3).toLowerCase()}</span></div>
          <div className="stat__label">busiest month</div>
        </div>
      )}
      {now.getFullYear() === year && (
        <div className="stat">
          <div className="stat__num">{isoWeek(now)}</div>
          <div className="stat__label">current week</div>
        </div>
      )}
    </div>
  );

  if (compact) {
    return (
      <div className="year year--compact">
        <ul className="ycards">
          {MONTHS.map((name, m) => (
            <li key={name}>
              <button
                type="button"
                className={`ycard ${m === focus ? 'is-focus' : ''}`}
                aria-label={`${name} ${year}, ${counts[m]} events. Open month`}
                onClick={() => onOpenMonth(new Date(year, m, 1))}
              >
                <span className="ycard__name" aria-hidden="true">{name.slice(0, 3).toLowerCase()}</span>
                <span className="ycard__count" aria-hidden="true">
                  <span className="ycard__num">{counts[m]}</span>
                  ev
                </span>
              </button>
            </li>
          ))}
        </ul>
        {stats}
      </div>
    );
  }

  return (
    <div className="year">
      {/* a click on a day is for the mouse (delegated); from the keyboard: month name → month */}
      <div className="year__grid" onMouseLeave={() => setHover(null)} onClick={onGridClick}>
        {MONTHS.map((name, m) => {
          const first = new Date(year, m, 1);
          const dim = daysInMonth(year, m);
          const offset = (first.getDay() + 6) % 7;
          const rows = Math.ceil((offset + dim) / 7);
          const dist = focus < 0 ? 1 : Math.min(4, Math.abs(m - focus));
          const nowYear = now.getFullYear();
          const past = year < nowYear || (year === nowYear && m < now.getMonth());
          return (
            <section
              key={name}
              className={`ymonth ${m === focus ? 'is-focus' : ''} ${past ? 'is-past' : ''}`}
              style={{ '--dist': dist }}
              onMouseEnter={() => setHover(m)}
              aria-label={`${name} ${year}`}
            >
              <div className="ymonth__head">
                <button
                  type="button"
                  className="ymonth__name"
                  onFocus={() => setHover(m)}
                  onClick={() => onOpenMonth(first)}
                  aria-label={`${name} ${year}, ${counts[m]} events. Open month`}
                >
                  {name.slice(0, 3).toLowerCase()}
                </button>
                <span className="ymonth__count" aria-hidden="true">
                  {counts[m]}
                  {' '}
                  ev
                </span>
              </div>
              <div className="ymonth__days" aria-hidden="true">
                <div className="ymonth__wk">wk</div>
                {DOW.map(([key, letter]) => <div key={key} className="ymonth__dow">{letter}</div>)}
                {Array.from({ length: rows }, (_, r) => {
                  const monday = addDays(startOfWeek(first), r * 7);
                  const thisWeek = sameDay(startOfWeek(now), monday);
                  return [
                    <div key={`w${r}`} className={`ymonth__wk ${thisWeek ? 'is-now' : ''}`}>{isoWeek(monday)}</div>,
                    ...Array.from({ length: 7 }, (cell, i) => {
                      const n = r * 7 + i - offset + 1;
                      if (n < 1 || n > dim) return <div key={`${r}-${i}`} />;
                      const day = new Date(year, m, n);
                      const key = dateKey(day);
                      const list = byDay.get(key);
                      const today = sameDay(day, now);
                      return (
                        <div key={key} data-day={key} className={`yday ${today ? 'is-today' : ''}`}>
                          {n}
                          {list && !today && <span className="yday__bar" style={{ background: eventColor(list[0]) }} />}
                        </div>
                      );
                    }),
                  ];
                })}
              </div>
            </section>
          );
        })}
      </div>

      {stats}
    </div>
  );
}

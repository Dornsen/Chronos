import { useEffect, useMemo, useState } from 'react';

import { getMood, getMoodStats } from '../../api/mood';
import { useAuth } from '../../context/AuthContext';
import { dateKey, daysInMonth, MONTHS } from '../../lib/dates';
import { LEVELS, levelWord } from '../../lib/mood';
import MoodRing from './MoodRing';

const DAY_KEYS = Array.from({ length: 31 }, (_, i) => `d${i + 1}`);
const DAY_HEAD = Array.from({ length: 31 }, (_, i) => (i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : ''));
const pad = (n) => String(n).padStart(2, '0');
const signed = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`;

// Mood map of the year: 12 rows × 31 days, stats of the focused month on the right.
export default function MoodYearView({
  year, now, compact, calendarsById, onOpenMonth,
}) {
  const { token } = useAuth();
  const thisYear = now.getFullYear() === year;
  const [entries, setEntries] = useState(null);
  const [yearStats, setYearStats] = useState(null);
  const [monthStats, setMonthStats] = useState({});
  const [focus, setFocus] = useState(thisYear ? now.getMonth() : 0);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setEntries(null);
    setMonthStats({});
    setFocus(thisYear ? now.getMonth() : 0);
    Promise.all([
      getMood(token, `${year}-01-01`, `${year}-12-31`),
      getMoodStats(token, { year }),
    ])
      .then(([mood, stats]) => {
        if (cancelled) return;
        setEntries(new Map(mood.entries.map((e) => [e.date, e.level])));
        setYearStats(stats);
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => { cancelled = true; };
  }, [token, year]);

  const monthKey = `${year}-${pad(focus + 1)}`;
  useEffect(() => {
    if (monthStats[monthKey]) return undefined;
    let cancelled = false;
    getMoodStats(token, { month: monthKey })
      .then((stats) => {
        if (!cancelled) setMonthStats((prev) => ({ ...prev, [monthKey]: stats }));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [token, monthKey, monthStats]);

  const todayKey = dateKey(now);
  const months = useMemo(() => MONTHS.map((name, m) => {
    const dim = daysInMonth(year, m);
    const days = DAY_HEAD.map((_, i) => {
      const n = i + 1; // day of the month is a stable key within the row
      if (i >= dim) return { n, kind: 'none' };
      const key = `${year}-${pad(m + 1)}-${pad(n)}`;
      const level = entries?.get(key);
      if (level) return { n, kind: 'mood', level };
      return { n, kind: key <= todayKey ? 'miss' : 'none' };
    });
    const levels = days.filter((d) => d.kind === 'mood').map((d) => d.level);
    const avg = levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : null;
    return {
      name, m, days, logged: levels.length, avg,
    };
  }), [entries, year, todayKey]);

  const st = monthStats[monthKey];
  const focusMonth = months[focus];
  const distMax = st ? Math.max(1, ...Object.values(st.distribution)) : 1;
  const lighter = st?.byCalendar?.[0];
  const heavier = st?.byCalendar?.length > 1 ? st.byCalendar[st.byCalendar.length - 1] : null;
  const isNowMonth = thisYear && focus === now.getMonth();

  if (error) {
    return (
      <p className="banner" role="alert">
        Could not load mood:
        {' '}
        {error}
      </p>
    );
  }

  return (
    <div className="moodyear">
      <div className="moodmap" onMouseLeave={() => setFocus(thisYear ? now.getMonth() : focus)}>
        <div className="moodmap__row moodmap__head" aria-hidden="true">
          <span />
          {DAY_HEAD.map((h, i) => <span key={DAY_KEYS[i]}>{h}</span>)}
        </div>
        {months.map((mo) => {
          const dist = Math.min(Math.abs(mo.m - focus), 4);
          return (
            <button
              key={mo.m}
              type="button"
              className={`moodmap__row ${mo.m === focus ? 'is-focus' : ''}`}
              style={{ '--dist': dist }}
              aria-label={mo.logged
                ? `${mo.name}: mostly ${levelWord(mo.avg)}, ${mo.logged} days logged. Open month`
                : `${mo.name}: nothing logged. Open month`}
              onMouseEnter={() => setFocus(mo.m)}
              onFocus={() => setFocus(mo.m)}
              onClick={() => onOpenMonth(new Date(year, mo.m, 1))}
            >
              <span className="moodmap__name" aria-hidden="true">{mo.name.slice(0, 3).toLowerCase()}</span>
              {mo.days.map((d) => (
                <span key={d.n} className="moodmap__day" aria-hidden="true">
                  {d.kind === 'mood' && <MoodRing level={d.level} size={compact ? 10 : 19} />}
                  {d.kind === 'miss' && <span className="moodmap__miss" />}
                </span>
              ))}
            </button>
          );
        })}
      </div>

      <section className="moodstats" aria-live="polite" aria-label={`${focusMonth.name} mood`}>
        <div className="moodstats__head caps">
          <span>
            {focusMonth.name.slice(0, 3).toUpperCase()}
            {isNowMonth ? ' · SO FAR' : ''}
          </span>
          <span>{st ? `${st.logged} / ${st.days} DAYS` : ''}</span>
        </div>
        <div className="moodstats__big">
          <MoodRing level={st?.average} size={128} inner className="moodstats__ring moodstats__ring--blur" />
          <MoodRing level={st?.average} size={128} inner className="moodstats__ring" />
          <div className="moodstats__word">
            <span className={`moodstats__level ${st?.average ? '' : 'is-empty'}`}>
              {st?.average ? levelWord(st.average) : 'not yet'}
            </span>
            <span className="moodstats__avg">{st?.average ? `${st.average.toFixed(1)} avg` : '— avg'}</span>
          </div>
        </div>

        <ul className="moodstats__dist">
          {[...LEVELS].reverse().map((l) => {
            const n = st?.distribution?.[l.level] || 0;
            return (
              <li key={l.level}>
                <MoodRing level={l.level} size={18} />
                <span className="moodstats__w">{l.word}</span>
                <span className="moodstats__bar" aria-hidden="true">
                  <span style={{ width: `${Math.round((n / distMax) * 100)}%` }} />
                </span>
                <span className="moodstats__n">{n}</span>
              </li>
            );
          })}
        </ul>

        {(lighter || heavier) && (
          <div className="moodstats__cals">
            {lighter && <CalDelta title="Lighter with" item={lighter} calendarsById={calendarsById} />}
            {heavier && <CalDelta title="Heavier with" item={heavier} calendarsById={calendarsById} />}
          </div>
        )}
      </section>

      {yearStats && (
        <div className="year__stats moodyear__totals">
          <div className="stat">
            <div className="stat__num">{yearStats.logged}</div>
            <div className="stat__label">days logged</div>
          </div>
          {yearStats.bestMonth && (
            <div className="stat">
              <div className="stat__num"><span className="moodyear__best">{MONTHS[Number(yearStats.bestMonth.month.slice(5)) - 1].slice(0, 3).toLowerCase()}</span></div>
              <div className="stat__label">lightest month</div>
            </div>
          )}
          {thisYear && (
          <div className="stat">
            <div className="stat__num">{yearStats.streak}</div>
            <div className="stat__label">day streak</div>
          </div>
          )}
        </div>
      )}
    </div>
  );
}

function CalDelta({ title, item, calendarsById }) {
  return (
    <div className="moodstats__cal">
      <div className="caps">{title}</div>
      <div className="moodstats__calname">
        <span className="moodstats__sq" aria-hidden="true" style={{ background: calendarsById[item.calendar]?.color || 'var(--c-mute)' }} />
        {item.name.toLowerCase()}
      </div>
      <div className="moodstats__delta">{signed(item.delta)}</div>
    </div>
  );
}

import {
  useCallback, useLayoutEffect, useMemo, useState,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Grain from '../../components/Grain';
import Enso from '../../components/Enso';
import Popover from '../../components/Popover';
import QuickCreate from '../../components/calendar/QuickCreate';
import {
  AccountMenu, ALL_ID, calendarPath, SearchBox,
} from '../../components/calendar/HeaderParts';
import { useCalendars } from '../../hooks/useCalendars';
import { useEvents } from '../../hooks/useEvents';
import { useHotkeys } from '../../hooks/useHotkeys';
import { useNow } from '../../hooks/useNow';
import {
  addMonths, DOW_SHORT, dayOfWeek, defaultStartFor, formatDayTiny, MONTHS, sameDay, startOfMonth,
  timeKey,
} from '../../lib/dates';
import { KEYS, readJSON } from '../../lib/storage';
import { applyAppTheme, getAppTheme, setAppTheme } from '../../theme/themes';
import { withTransition } from '../../lib/transitions';
import './calendar.css';
import './transitions.css';

const pad2 = (n) => String(n).padStart(2, '0');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function paperWhen(ev) {
  const day = formatDayTiny(ev.startsAt);
  return ev.allDay ? day : `${day} ${timeKey(ev.startsAt)}`;
}

function badgeFor(evs, now) {
  // today: started today or still going
  const today = evs
    .filter((e) => sameDay(e.startsAt, now) || (e.startsAt <= now && e.endsAt >= now))
    .length;
  if (today) return `today · ${today}`;
  const next = evs.find((e) => e.startsAt > now);
  if (!next) return 'nothing planned';
  const days = Math.round((startOfDay(next.startsAt) - startOfDay(now)) / 86400000);
  if (days < 7) return `next · ${DOW_SHORT[dayOfWeek(next.startsAt)].toLowerCase()}`;
  return `next · ${formatDayTiny(next.startsAt)}`;
}

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

// Home: one folder per calendar; "All" = every visible calendar.
// The focused folder previews its next two events.
export default function CalendarsHome() {
  const navigate = useNavigate();
  const now = useNow();
  const {
    calendars: calendarList, loading: calendarsLoading, error,
  } = useCalendars({ live: true });
  // null = not loaded yet
  const calendars = calendarsLoading && calendarList.length === 0 ? null : calendarList;
  const [themeId, setThemeId] = useState(getAppTheme);
  const [focus, setFocus] = useState(() => readJSON(KEYS.lastCalendar, ALL_ID));
  const [create, setCreate] = useState(null);
  const closeCreate = useCallback(() => setCreate(null), []);

  useLayoutEffect(() => applyAppTheme(themeId), [themeId]);

  // the bounds change only with a new month, not every minute with now
  const monthKey = `${now.getFullYear()}-${now.getMonth()}`;
  const from = useMemo(() => startOfMonth(now), [monthKey]);
  const to = useMemo(() => addMonths(from, 3), [from]);
  const visibleIds = useMemo(
    () => (calendars ? calendars.filter((c) => !c.hidden).map((c) => c._id) : null),
    [calendars],
  );
  const { events, reload } = useEvents(from, to, visibleIds);

  const monthEnd = useMemo(() => addMonths(from, 1), [from]);
  const folders = useMemo(() => {
    if (!calendars) return [];
    const upcoming = (list) => list.filter((e) => e.endsAt >= now || sameDay(e.startsAt, now));
    const inMonth = (list) => list.filter((e) => e.startsAt < monthEnd && e.endsAt >= from);
    const visible = calendars.filter((c) => !c.hidden);
    const all = {
      _id: ALL_ID,
      name: 'All',
      tab: 'everything',
      colors: visible.map((c) => c.color),
      events,
      meta: `${plural(inMonth(events).length, 'event')} · ${plural(visible.length, 'calendar')} together`,
    };
    const rest = [...calendars]
      .sort((a, b) => Number(a.hidden) - Number(b.hidden))
      .map((c) => {
        const evs = events.filter((e) => e.calendar === c._id);
        const others = (c.members?.length ?? 1) - 1;
        let tab = 'private';
        if (c.isHolidays) tab = 'read-only';
        else if (c.role === 'viewer') tab = 'viewer';
        else if (c.role === 'editor') tab = 'editor';
        else if (others > 0) tab = 'shared';
        if (c.hidden) tab = 'hidden';
        let meta = others > 0 ? `shared with ${others}` : 'private';
        if (c.isHolidays) meta = 'from your region';
        if (c.role === 'viewer') meta = 'view only';
        return {
          ...c,
          tab,
          colors: [c.color],
          events: evs,
          meta: c.hidden ? 'hidden from All' : `${plural(inMonth(evs).length, 'event')} · ${meta}`,
        };
      });
    return [all, ...rest].map((f) => ({
      ...f,
      count: f.hidden ? '––' : pad2(inMonth(f.events).length),
      next: upcoming(f.events).slice(0, 2),
      badge: f.hidden ? 'hidden' : badgeFor(f.events, now),
    }));
  }, [calendars, events, now, from, monthEnd]);

  const writable = (calendars || []).filter((c) => !c.isHolidays && !c.hidden && (c.role === 'owner' || c.role === 'editor'));
  const monthCount = folders[0] ? folders[0].count : '00';

  function openCreate(anchor = null) {
    setCreate({ start: defaultStartFor(now, now), anchor });
  }

  // The button opens the full creation page (as the task requires); the N key opens the quick popup
  function newEvent() {
    const start = defaultStartFor(now, now);
    const params = new URLSearchParams({
      date: `${start.getFullYear()}-${pad2(start.getMonth() + 1)}-${pad2(start.getDate())}`,
      start: timeKey(start),
      end: timeKey(new Date(start.getTime() + 3600000)),
    });
    withTransition('page', () => navigate(`/events/new?${params}`));
  }

  useHotkeys({
    n: () => openCreate(),
  }, !create);

  function pickTheme(id) {
    setAppTheme(id);
    setThemeId(id);
  }

  return (
    <div className="app app--home">
      <Grain />
      <div className="bgword bgword--home" aria-hidden="true">yours</div>

      <header className="topbar topbar--home">
        <Link to="/" className="logo" aria-current="page">
          <Enso size={18} className="logo__enso" />
          chronos/
        </Link>
        <div className="topbar__spacer" />
        <SearchBox />
        <button type="button" className="btn btn--accent btn--new" onClick={newEvent} aria-keyshortcuts="n" aria-label="New event" title="New event (N)">
          <span aria-hidden="true">+</span>
          <span className="btn__label" aria-hidden="true">new event</span>
        </button>
        <AccountMenu themeId={themeId} onTheme={pickTheme} />
      </header>

      <main className="home">
        <div className="home__head">
          <div>
            <h1 className="home__title">Calendars</h1>
            <p className="caps home__meta">
              {calendars ? `${folders.length} folders · ${Number(monthCount)} events in ${MONTHS[now.getMonth()]} · today ${DOW_SHORT[dayOfWeek(now)]} ${now.getDate()}` : 'loading…'}
            </p>
          </div>
          <Link to="/calendars/new" className="btn btn--outline">+ new calendar</Link>
        </div>

        {error && (
        <p className="banner" role="alert">
          Could not load calendars:
          {' '}
          {error}
        </p>
        )}

        <ul className="folders">
          {folders.map((f) => {
            const isFocus = f._id === focus;
            return (
              <li key={f._id}>
                <button
                  type="button"
                  className={`folder ${isFocus ? 'is-focus' : ''} ${f.hidden ? 'is-hidden' : ''}`}
                  style={{ '--cal': f._id === ALL_ID ? 'var(--c-accent)' : f.color }}
                  onMouseEnter={() => setFocus(f._id)}
                  onFocus={() => setFocus(f._id)}
                  onClick={() => {
                    withTransition('page', () => navigate(calendarPath(f._id, readJSON(KEYS.lastView, 'month'))));
                  }}
                  aria-label={`${f.name}: ${f.meta}. ${f.next[0] ? `Next: ${f.next[0].name}, ${paperWhen(f.next[0])}.` : ''} Open`}
                >
                  <span className="folder__art" aria-hidden="true">
                    <span className="folder__tab">{f.tab}</span>
                    <span className="folder__back" />
                    {f.next.map((ev, i) => (
                      <span key={ev._id} className={`folder__paper folder__paper--${i}`}>
                        <span className={`folder__when ${i ? 'folder__when--dark' : ''}`}>{paperWhen(ev)}</span>
                        <span className="folder__ev">{ev.name}</span>
                      </span>
                    ))}
                    <span className="folder__front">
                      <span className="folder__count">{f.count}</span>
                      <span className="folder__colors">
                        {f.colors.slice(0, 8).map((c, i) => (
                          // colors can repeat; the list is static
                          <span key={i} style={{ background: c }} />
                        ))}
                      </span>
                      <span className="folder__badge">{f.badge}</span>
                    </span>
                  </span>
                  <span className="folder__name"><span>{f.name}</span></span>
                  <span className="folder__meta">{f.meta}</span>
                </button>
                {f._id !== ALL_ID && (
                  <Link
                    to={`/calendars/${f._id}`}
                    className="folder__edit"
                    aria-label={`${f.name} settings`}
                    title="Calendar settings"
                    onMouseEnter={() => setFocus(f._id)}
                    onFocus={() => setFocus(f._id)}
                  >
                    <span aria-hidden="true">⋯</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </main>

      {create && (
        <Popover anchor={create.anchor} onClose={closeCreate} label="New event" className="popover--paper">
          <QuickCreate
            initial={create}
            calendars={writable}
            defaultCalendarId={writable.find((c) => c.isMain)?._id}
            onClose={closeCreate}
            onCreated={reload}
          />
        </Popover>
      )}
    </div>
  );
}

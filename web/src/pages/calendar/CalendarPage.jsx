import {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
} from 'react';
import {
  Link, Navigate, useNavigate, useParams, useSearchParams,
} from 'react-router-dom';
import Grain from '../../components/Grain';
import EventMark from '../../components/EventMark';
import Popover from '../../components/Popover';
import EventPreview from '../../components/calendar/EventPreview';
import QuickCreate from '../../components/calendar/QuickCreate';
import MonthView from '../../components/calendar/MonthView';
import WeekView from '../../components/calendar/WeekView';
import YearView from '../../components/calendar/YearView';
import { AgendaList, dayHeading, WeekAgenda } from '../../components/calendar/DayAgenda';
import MoodCheckIn from '../../components/mood/MoodCheckIn';
import MoodRing from '../../components/mood/MoodRing';
import MoodYearView from '../../components/mood/MoodYearView';
import { useAuth } from '../../context/AuthContext';
import { useMoodRange } from '../../hooks/useMood';
import { levelWord, moodSettings } from '../../lib/mood';
import {
  AccountMenu, ALL_ID, CalendarSwitcher, calendarPath, SearchBox,
} from '../../components/calendar/HeaderParts';
import { useCalendars } from '../../hooks/useCalendars';
import { useEvents } from '../../hooks/useEvents';
import { useHotkeys } from '../../hooks/useHotkeys';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useNow } from '../../hooks/useNow';
import {
  addDays, addMonths, addYears, dateKey, defaultStartFor, formatDayLong, formatWeekRange, isoWeek,
  MONTHS, parseDateKey, startOfDay, startOfMonth, startOfWeek, startOfYear, timeKey,
} from '../../lib/dates';
import {
  ariaLabel, CATEGORIES, CATEGORY_LABEL, groupByDay, timeLabel,
} from '../../lib/events';
import { KEYS, readJSON, writeJSON } from '../../lib/storage';
import {
  applyAppTheme, getAppTheme, getCalendarTheme, setCalendarTheme,
} from '../../theme/themes';
import { withTransition } from '../../lib/transitions';
import './calendar.css';
import './transitions.css';

const VIEWS = ['week', 'month', 'year'];
const EMPTY_MAP = new Map();

function rangeFor(view, date) {
  if (view === 'week') {
    const from = startOfWeek(date);
    return { from, to: addDays(from, 7) };
  }
  if (view === 'year') {
    const from = startOfYear(date);
    return { from, to: new Date(from.getFullYear() + 1, 0, 1) };
  }
  const first = startOfMonth(date);
  const from = startOfWeek(first);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  return { from, to: addDays(startOfWeek(last), 7) };
}

function step(view, date, dir) {
  if (view === 'week') return addDays(date, 7 * dir);
  if (view === 'year') return addYears(date, dir);
  return addMonths(date, dir);
}

export default function CalendarPage() {
  const { calendarId, view: viewParam } = useParams();
  const view = VIEWS.includes(viewParam) ? viewParam : 'month';
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const now = useNow();
  const wide = useMediaQuery('(min-width: 1100px)');
  const compact = useMediaQuery('(max-width: 640px)');

  const date = useMemo(
    () => parseDateKey(searchParams.get('date')) || startOfDay(new Date()),
    [searchParams],
  );
  const dateParam = searchParams.get('date') || undefined;

  const {
    calendars: calendarList, loading: calendarsLoading, reload: reloadCalendars,
  } = useCalendars({ live: true });
  // null = not loaded yet
  const calendars = calendarsLoading && calendarList.length === 0 ? null : calendarList;
  useEffect(() => {
    window.addEventListener('focus', reloadCalendars);
    return () => window.removeEventListener('focus', reloadCalendars);
  }, [reloadCalendars]);
  const isAll = calendarId === ALL_ID;
  const calendar = !isAll && calendars ? calendars.find((c) => c._id === calendarId) : null;
  const calendarsById = useMemo(
    () => Object.fromEntries((calendars || []).map((c) => [c._id, c])),
    [calendars],
  );

  // ---------- theme ----------
  const [themeId, setThemeId] = useState(
    () => (isAll ? getAppTheme() : getCalendarTheme(calendarId)),
  );
  useEffect(() => {
    setThemeId(isAll ? getAppTheme() : getCalendarTheme(calendarId));
  }, [calendarId, isAll]);
  // layout effect: theme must be set before the transition's "after" snapshot
  useLayoutEffect(() => {
    applyAppTheme(themeId || (isAll ? null : getAppTheme()));
  }, [themeId, isAll]);
  function pickTheme(id) {
    if (isAll) {
      writeJSON(KEYS.appTheme, id);
    } else {
      setCalendarTheme(calendarId, id);
    }
    setThemeId(id);
  }

  useEffect(() => {
    writeJSON(KEYS.lastCalendar, calendarId);
    writeJSON(KEYS.lastView, view);
  }, [calendarId, view]);

  // ---------- events ----------
  const { from, to } = useMemo(() => rangeFor(view, date), [view, date]);
  const calendarIds = useMemo(() => {
    if (!calendars) return null;
    if (isAll) return calendars.filter((c) => !c.hidden).map((c) => c._id);
    return calendar ? [calendar._id] : [];
  }, [calendars, calendar, isAll]);
  const {
    events, reload, error: eventsError,
  } = useEvents(from, to, calendarIds, { includeInvited: isAll });

  const [hiddenTypes, setHiddenTypes] = useState(() => readJSON(KEYS.hiddenTypes, []));
  const visible = useMemo(
    () => events.filter((ev) => !hiddenTypes.includes(ev.category)),
    [events, hiddenTypes],
  );
  function toggleType(type) {
    const next = hiddenTypes.includes(type)
      ? hiddenTypes.filter((t) => t !== type)
      : [...hiddenTypes, type];
    setHiddenTypes(next);
    writeJSON(KEYS.hiddenTypes, next);
  }

  const writable = useMemo(
    () => (calendars || []).filter((c) => !c.isHolidays && !c.hidden && (c.role === 'owner' || c.role === 'editor')),
    [calendars],
  );

  // Read-only calendar (viewer / Holidays): clicks on the grid do not open create
  const canCreateHere = isAll ? writable.length > 0 : writable.some((c) => c._id === calendarId);

  // ---------- mood + notes ----------
  const { user } = useAuth();
  const mood = moodSettings(user);
  const moodRings = mood.enabled && mood.showOnMonth;
  const layer = view === 'year' && mood.enabled && mood.yearMap && searchParams.get('layer') === 'mood' ? 'mood' : 'events';
  const moodRange = useMoodRange(dateKey(from), dateKey(addDays(to, -1)), { enabled: view === 'month' });
  const [checkin, setCheckin] = useState(null); // { day, anchor }
  const closeCheckin = useCallback(() => setCheckin(null), []);
  const todayKey = dateKey(now);
  const [checkinLater, setCheckinLater] = useState(() => readJSON(KEYS.checkinLater, null));
  // Evening "how was today?" card to the right of the month (wide screens)
  const autoCheckin = view === 'month' && wide && !compact && mood.enabled && mood.checkIn
    && moodRange.loaded && now >= from && now < to
    && !moodRange.entries.has(todayKey)
    && timeKey(now) >= mood.checkInTime
    && checkinLater !== todayKey;
  function checkinDone() {
    setCheckinLater(todayKey);
    writeJSON(KEYS.checkinLater, todayKey);
  }

  // phones: the day picked in month view (agenda under the grid)
  const [picked, setPicked] = useState(null);
  useEffect(() => setPicked(null), [view, dateParam]);
  const pickedDay = picked || sameMonthOrToday(view, date, now);
  const pickedList = useMemo(
    () => (compact && view === 'month' ? groupByDay(visible).get(dateKey(pickedDay)) || [] : []),
    [compact, view, visible, pickedDay.getTime()],
  );

  // ---------- overlays ----------
  const [preview, setPreview] = useState(null); // { event, anchor }
  const [selectedId, setSelectedId] = useState(null); // week side panel
  const [create, setCreate] = useState(null); // { start, end, allDay, anchor }
  const [dayList, setDayList] = useState(null); // { day, list, anchor }
  const closePreview = useCallback(() => setPreview(null), []);
  const closeCreate = useCallback(() => setCreate(null), []);
  const closeDayList = useCallback(() => setDayList(null), []);

  const sidePanel = view === 'week' && wide;

  function select(ev, anchor) {
    setDayList(null);
    setSelectedId(ev._id);
    if (!sidePanel) setPreview({ eventId: ev._id, anchor });
  }

  function openCreate({
    day, start, end, allDay, anchor,
  }) {
    if (!canCreateHere) return;
    setPreview(null);
    setDayList(null);
    const s = start || defaultStartFor(day || date, now);
    setCreate({
      start: s, end, allDay, anchor,
    });
  }

  function openEdit(ev) {
    const anchor = preview?.anchor || null;
    setPreview(null);
    setDayList(null);
    setCreate({ event: ev, anchor });
  }

  function onChanged({ deleted } = {}) {
    if (deleted && selectedId === deleted) setSelectedId(null);
    reload();
  }

  // ?event=<id>[&edit=1]: open once events are loaded
  const linkedId = searchParams.get('event');
  const linkedEdit = searchParams.get('edit') === '1';
  useEffect(() => {
    if (!linkedId) return;
    const ev = events.find((e) => e._id === linkedId);
    if (!ev) return;
    if (linkedEdit && ev.canEdit) openEdit(ev);
    else select(ev, null);
    setSearchParams(dateParam ? { date: dateParam } : {}, { replace: true });
  }, [linkedId, linkedEdit, events]);

  // ---------- navigation ----------
  const go = useCallback((d, dir) => {
    const params = { date: dateKey(d) };
    if (layer === 'mood') params.layer = 'mood';
    withTransition(dir || (d < date ? 'prev' : 'next'), () => setSearchParams(params));
  }, [setSearchParams, date, layer]);
  const setLayer = (next) => {
    const params = dateParam ? { date: dateParam } : {};
    if (next === 'mood') params.layer = 'mood';
    withTransition('view', () => setSearchParams(params));
  };
  const goView = useCallback((v, d = date) => {
    withTransition('view', () => navigate(calendarPath(calendarId, v, dateKey(d))));
  }, [navigate, calendarId, date]);
  const prev = () => go(step(view, date, -1), 'prev');
  const next = () => go(step(view, date, 1), 'next');
  const today = () => go(new Date());
  const defaultDay = () => (compact && view === 'month' ? pickedDay : sameMonthOrToday(view, date, now));
  // The N key: quick create in a popup (in a read-only calendar: the full form)
  const quickEvent = () => {
    if (!canCreateHere) navigate('/events/new');
    else openCreate({ day: defaultDay() });
  };
  // The "new event" button: the full creation page (as the task requires), with the date and calendar
  const newEvent = () => {
    const start = defaultStartFor(defaultDay(), now);
    const params = new URLSearchParams({
      date: dateKey(start),
      start: timeKey(start),
      end: timeKey(new Date(start.getTime() + 3600000)),
    });
    const target = isAll ? writable.find((c) => c.isMain) : writable.find((c) => c._id === calendarId);
    if (target) params.set('calendar', target._id);
    withTransition('page', () => navigate(`/events/new?${params}`));
  };

  // phones: horizontal swipe on the grid pages through periods
  const touch = useRef(null);
  const swipe = compact ? {
    onTouchStart: (e) => {
      const t = e.touches[0];
      touch.current = { x: t.clientX, y: t.clientY };
    },
    onTouchEnd: (e) => {
      if (!touch.current) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - touch.current.x;
      const dy = t.clientY - touch.current.y;
      touch.current = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? next : prev)();
    },
  } : {};

  const overlayOpen = Boolean(create || preview || dayList || checkin);
  useHotkeys({
    n: quickEvent,
    t: today,
    ArrowLeft: prev,
    ArrowRight: next,
    j: next,
    k: prev,
    w: () => goView('week'),
    m: () => goView('month'),
    y: () => goView('year'),
  }, !overlayOpen);

  // ---------- render ----------
  if (calendars && !isAll && !calendar) return <Navigate to="/" replace />;

  const previewEvent = preview && events.find((e) => e._id === preview.eventId);
  const weekStart = startOfWeek(date);
  const inWeek = sidePanel
    ? visible.filter((e) => e.startsAt < to && (e.endsAt > from || e.startsAt >= from))
    : [];
  const panelEvent = sidePanel
    ? inWeek.find((e) => e._id === selectedId)
      || inWeek.find((e) => e.endsAt >= now)
      || inWeek[0]
    : null;

  let title;
  let sub = null;
  if (view === 'week') {
    title = `Week ${isoWeek(weekStart)}`;
    sub = formatWeekRange(weekStart);
  } else if (view === 'year') {
    title = String(date.getFullYear());
  } else {
    title = MONTHS[date.getMonth()];
    sub = String(date.getFullYear());
  }

  let roleLabel = null;
  if (calendar?.isHolidays || calendar?.role === 'viewer') roleLabel = 'read-only';
  else if (calendar?.role === 'editor') roleLabel = 'editor';

  const unit = VIEWS.includes(view) ? view : 'month';
  const bgWord = view === 'year' ? String(date.getFullYear()) : 'now';

  // Year layer switch: in the header (as in the mockup), on a phone as a separate row
  const layerSwitch = view === 'year' && mood.enabled && mood.yearMap && (
    <div className="layers" role="group" aria-label="Layer">
      {['events', 'mood'].map((l) => (
        <button key={l} type="button" className={`layers__btn ${layer === l ? 'is-on' : ''}`} aria-pressed={layer === l} onClick={() => setLayer(l)}>
          {l}
        </button>
      ))}
    </div>
  );

  return (
    <div className={`app app--${view} ${canCreateHere ? '' : 'is-readonly'}`}>
      <Grain />
      <div className={`bgword bgword--${view}`} aria-hidden="true">{bgWord}</div>

      <header className="topbar">
        <CalendarSwitcher
          calendars={calendars || []}
          currentId={calendarId}
          view={view}
          dateParam={dateParam}
        />

        <div className="topbar__paging">
          <button type="button" className="hbtn" onClick={prev} aria-label={`Previous ${unit}`} aria-keyshortcuts="ArrowLeft">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
          </button>
          <button type="button" className="hbtn" onClick={next} aria-label={`Next ${unit}`} aria-keyshortcuts="ArrowRight">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
          </button>
          <button type="button" className="hbtn" onClick={today} aria-keyshortcuts="t">today</button>
        </div>

        <h1 className="topbar__title" aria-live="polite">
          {title}
          {sub && <span className={`topbar__sub topbar__sub--${view}`}>{sub}</span>}
          {roleLabel && <span className="role-chip">{roleLabel}</span>}
        </h1>

        {!compact && layerSwitch}

        <nav aria-label="View" className="tabs">
          {VIEWS.map((v) => (
            <a
              key={v}
              href={calendarPath(calendarId, v, dateParam)}
              data-own-transition
              className={`tab ${v === view ? 'is-on' : ''}`}
              aria-current={v === view ? 'page' : undefined}
              aria-keyshortcuts={v[0]}
              onClick={(e) => {
                e.preventDefault();
                goView(v);
              }}
            >
              {v}
            </a>
          ))}
        </nav>

        <SearchBox />
        <button type="button" className="btn btn--accent btn--new" onClick={newEvent} aria-keyshortcuts="n" aria-label="New event" title="New event (N)">
          <span aria-hidden="true">+</span>
          <span className="btn__label" aria-hidden="true">new event</span>
        </button>
        <AccountMenu
          themeId={themeId}
          onTheme={pickTheme}
          themeLabel={isAll ? 'App theme' : `Theme for ${calendar?.name || 'this calendar'}`}
        />
      </header>

      {(view === 'month' || (compact && view === 'week')) && (
        <div className="toolbar">
          <div className="types" role="group" aria-label="Show event types">
            {CATEGORIES.map((c) => {
              const on = !hiddenTypes.includes(c);
              return (
                <button key={c} type="button" className={`chip ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => toggleType(c)}>
                  <EventMark category={c} />
                  {CATEGORY_LABEL[c]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {compact && layerSwitch && <div className="toolbar">{layerSwitch}</div>}

      {eventsError && (
        <p className="banner" role="alert">
          Could not load events:
          {' '}
          {eventsError.message}
        </p>
      )}

      <main className={`stage ${sidePanel ? 'stage--panel' : ''} ${autoCheckin ? 'stage--checkin' : ''}`} {...swipe}>
        {view === 'month' && (
          <MonthView
            compact={compact}
            pickedDay={pickedDay}
            onPickDay={setPicked}
            date={date}
            events={visible}
            calendarsById={calendarsById}
            now={now}
            selectedId={preview?.eventId}
            creatingKey={create && !create.event ? dateKey(create.start) : null}
            onCreate={canCreateHere ? openCreate : null}
            onSelect={select}
            onShowDay={(day, list, anchor) => {
              setDayList({ day, ids: list.map((e) => e._id), anchor });
            }}
            onOpenWeek={(monday) => goView('week', monday)}
            mood={{
              entries: moodRings ? moodRange.entries : EMPTY_MAP,
              noteDates: moodRange.noteDates,
              rings: moodRings,
              onOpen: (day, anchor) => setCheckin({ day, anchor }),
            }}
          />
        )}
        {autoCheckin && (
          <aside className="panel panel--checkin" aria-label="Mood check-in">
            <MoodCheckIn
              day={now}
              entry={null}
              onSaved={() => moodRange.reload()}
              onClose={checkinDone}
            />
          </aside>
        )}
        {compact && view === 'month' && (
          <section className="agenda" aria-live="polite" aria-label={dayHeading(pickedDay, now)}>
            <div className="agenda__top">
              <h2 className="agenda__head caps">{dayHeading(pickedDay, now)}</h2>
              <Link to={`/day/${dateKey(pickedDay)}`} className="agenda__daylink">day →</Link>
            </div>
            {moodRings && pickedDay <= now && (
              <button
                type="button"
                className="agenda__mood"
                onClick={() => setCheckin({ day: pickedDay, anchor: null })}
              >
                <MoodRing level={moodRange.entries.get(dateKey(pickedDay))?.level} size={22} />
                <span>
                  {moodRange.entries.has(dateKey(pickedDay))
                    ? levelWord(moodRange.entries.get(dateKey(pickedDay)).level)
                    : 'how was it?'}
                </span>
              </button>
            )}
            <AgendaList
              day={pickedDay}
              events={pickedList}
              calendarsById={calendarsById}
              selectedId={preview?.eventId}
              onSelect={select}
            />
          </section>
        )}
        {compact && view === 'week' && (
          <WeekAgenda
            date={date}
            events={visible}
            calendarsById={calendarsById}
            now={now}
            selectedId={preview?.eventId}
            onSelect={select}
            onCreate={canCreateHere ? openCreate : null}
          />
        )}
        {!compact && view === 'week' && (
          <WeekView
            date={date}
            events={visible}
            calendarsById={calendarsById}
            now={now}
            selectedId={sidePanel ? panelEvent?._id : preview?.eventId}
            creating={create && !create.event ? create : null}
            onCreate={canCreateHere ? openCreate : null}
            onSelect={select}
          />
        )}
        {view === 'year' && layer === 'mood' && (
          <MoodYearView
            year={date.getFullYear()}
            now={now}
            compact={compact}
            calendarsById={calendarsById}
            onOpenMonth={(d) => goView('month', d)}
          />
        )}
        {view === 'year' && layer === 'events' && (
          <YearView
            date={date}
            events={visible}
            now={now}
            onOpenMonth={(d) => goView('month', d)}
            onOpenDay={(d) => goView('week', d)}
            compact={compact}
          />
        )}

        {sidePanel && (
          <aside className="panel" aria-label="Selected event">
            {panelEvent ? (
              <EventPreview
                key={panelEvent._id}
                event={panelEvent}
                calendarName={calendarsById[panelEvent.calendar]?.name}
                onChanged={onChanged}
                onEdit={openEdit}
              />
            ) : (
              <div className="preview preview--empty">
                <div className="preview__title-wrap"><h2 className="preview__title"><span>Free week</span></h2></div>
              </div>
            )}
            <WeekStats
              events={inWeek}
              calendars={isAll ? (calendars || []).filter((c) => !c.hidden) : [calendar]}
            />
          </aside>
        )}
      </main>

      {previewEvent && (
        <Popover anchor={preview.anchor} onClose={closePreview} label={previewEvent.name} className="popover--paper">
          <EventPreview
            event={previewEvent}
            calendarName={calendarsById[previewEvent.calendar]?.name}
            onClose={closePreview}
            onChanged={onChanged}
            onEdit={openEdit}
          />
        </Popover>
      )}

      {dayList && (
        <Popover anchor={dayList.anchor} onClose={closeDayList} label={formatDayLong(dayList.day)} className="popover--list">
          <div className="daylist">
            <div className="daylist__head">
              <h2>{formatDayLong(dayList.day)}</h2>
              <button type="button" className="qc__close" onClick={closeDayList} aria-label="Close">×</button>
            </div>
            <ul>
              {dayList.ids
                .map((id) => events.find((e) => e._id === id))
                .filter(Boolean)
                .map((ev) => (
                  <li key={ev._id}>
                    <button
                      type="button"
                      className="mev"
                      aria-label={ariaLabel(ev, calendarsById[ev.calendar]?.name)}
                      onClick={(e) => select(ev, e.currentTarget.getBoundingClientRect())}
                    >
                      <EventMark category={ev.category} color={ev.color} />
                      <span className="mev__name">{ev.name}</span>
                      <span className="mev__time">{timeLabel(ev)}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        </Popover>
      )}

      {checkin && (
        <Popover anchor={checkin.anchor} onClose={closeCheckin} label="Mood" className="popover--paper popover--checkin">
          <MoodCheckIn
            key={dateKey(checkin.day)}
            day={checkin.day}
            entry={moodRange.entries.get(dateKey(checkin.day)) || null}
            onSaved={() => moodRange.reload()}
            onClose={closeCheckin}
          />
        </Popover>
      )}

      {create && (
        <Popover anchor={create.anchor} onClose={closeCreate} label={create.event ? 'Edit event' : 'New event'} className="popover--paper">
          <QuickCreate
            key={create.event?._id || 'new'}
            initial={create}
            calendars={create.event && !writable.some((c) => c._id === create.event.calendar)
              ? [...writable, calendarsById[create.event.calendar]].filter(Boolean)
              : writable}
            defaultCalendarId={isAll ? writable.find((c) => c.isMain)?._id : calendarId}
            onClose={closeCreate}
            onCreated={(ev) => {
              setSelectedId(ev._id);
              reload();
            }}
          />
        </Popover>
      )}
    </div>
  );
}

// default day: today if visible, else the first visible day
function sameMonthOrToday(view, date, now) {
  const { from, to } = rangeFor(view, date);
  if (now >= from && now < to) return now;
  return view === 'month' ? startOfMonth(date) : from;
}

function WeekStats({ events, calendars }) {
  const hours = events.reduce((sum, ev) => (
    ev.category === 'arrangement' && !ev.allDay ? sum + (ev.endsAt - ev.startsAt) / 3600000 : sum
  ), 0);
  const due = events.filter((ev) => ev.category === 'task' && !ev.done).length;
  return (
    <section className="wstats" aria-label="This week">
      <h3 className="caps">THIS WEEK</h3>
      <div className="wstats__nums">
        <div className="stat">
          <div className="stat__num">{events.length}</div>
          <div className="stat__label">events</div>
        </div>
        <div className="stat">
          <div className="stat__num">{Math.round(hours)}</div>
          <div className="stat__label">hours booked</div>
        </div>
        <div className="stat">
          <div className="stat__num">{due}</div>
          <div className="stat__label">tasks due</div>
        </div>
      </div>
      <ul className="legend">
        {calendars.filter(Boolean).map((c) => (
          <li key={c._id}>
            <span aria-hidden="true" className="legend__dot" style={{ background: c.color }} />
            {c.name.toLowerCase()}
          </li>
        ))}
      </ul>
    </section>
  );
}

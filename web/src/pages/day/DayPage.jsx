import { useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';

import '../../styles/day.css';
import { confirmDialog } from '../../components/ConfirmDialog';
import EventMark from '../../components/EventMark';
import Popover from '../../components/Popover';
import MoodCheckIn from '../../components/mood/MoodCheckIn';
import MoodRing from '../../components/mood/MoodRing';
import { useAuth } from '../../context/AuthContext';
import { useCalendars } from '../../hooks/useCalendars';
import { useDayNotes } from '../../hooks/useDayNotes';
import { useEvents } from '../../hooks/useEvents';
import { useMoodRange } from '../../hooks/useMood';
import {
  addDays, dateKey, DOW_SHORT, isoWeek, MONTHS, parseDateKey, sameDay, startOfDay,
} from '../../lib/dates';
import { eventColor, groupByDay, timeLabel } from '../../lib/events';
import { levelWord, moodSettings } from '../../lib/mood';
import { KEYS, readJSON } from '../../lib/storage';

const timeOf = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });

// /day/2026-12-08: настрій дня, нотатка до дня, події з нотатками, нотатки календарів.
export default function DayPage() {
  const { date } = useParams();
  const day = parseDateKey(date);
  if (!day) return <Navigate to="/" replace />;
  return <Day key={date} day={day} />;
}

function Day({ day }) {
  const { user } = useAuth();
  const mood = moodSettings(user);
  const key = dateKey(day);
  const now = new Date();
  const isFuture = startOfDay(day) > startOfDay(now);
  const lastCalendar = readJSON(KEYS.lastCalendar, 'all');

  const { calendars } = useCalendars();
  const calendarsById = useMemo(
    () => Object.fromEntries(calendars.map((c) => [c._id, c])),
    [calendars],
  );
  const ids = useMemo(() => calendars.filter((c) => !c.hidden).map((c) => c._id), [calendars]);
  const from = useMemo(() => startOfDay(day), [key]);
  const to = useMemo(() => addDays(from, 1), [from]);
  const { events } = useEvents(from, to, calendars.length ? ids : null, { includeInvited: true });
  const dayEvents = useMemo(() => groupByDay(events).get(key) || [], [events, key]);

  // нотатки можна писати лише до подій календарів, де я учасник
  const noteable = dayEvents.filter((ev) => calendarsById[ev.calendar]);
  const dayCalendars = [...new Set(noteable.map((ev) => ev.calendar))]
    .map((id) => calendarsById[id]);
  const {
    notes, calendarNotes, error, add, edit, remove,
  } = useDayNotes(key, dayCalendars.map((c) => c._id));
  const dayNotes = notes.filter((n) => n.target === 'day');

  const moodRange = useMoodRange(key, key, { enabled: mood.enabled && !isFuture, notes: false });
  const entry = moodRange.entries.get(key);
  const [checkin, setCheckin] = useState(null);

  const [scope, setScope] = useState('day'); // "day" | event id | "cal:<id>"
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const inputRef = useRef(null);

  async function submit(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setSaving(true);
    setFormError('');
    try {
      if (scope === 'day') await add({ target: 'day', date: key, text });
      else if (scope.startsWith('cal:')) await add({ target: 'calendar', calendar: scope.slice(4), text });
      else await add({ target: 'event', event: scope, text });
      setDraft('');
    } catch (err) {
      setFormError(Object.values(err.details || {})[0] || err.message);
    } finally {
      setSaving(false);
    }
  }

  function noteOn(target) {
    setScope(target);
    inputRef.current?.focus();
  }

  const dow = DOW_SHORT[(day.getDay() + 6) % 7].toLowerCase();
  const title = `${dow} ${day.getDate()}`;
  const monthName = MONTHS[day.getMonth()];
  const scopes = [
    { id: 'day', label: 'this day' },
    ...noteable.map((ev) => ({ id: ev._id, label: ev.name.toLowerCase(), ev })),
    ...dayCalendars.map((c) => ({ id: `cal:${c._id}`, label: /calendar$/i.test(c.name) ? c.name.toLowerCase() : `${c.name.toLowerCase()} calendar`, color: c.color })),
  ];
  const scopeLabel = scopes.find((s) => s.id === scope)?.label || 'this day';

  return (
    <main className="day">
      <nav className="day__nav" aria-label="Day">
        <Link className="day__btn" to={`/calendar/${lastCalendar}/month?date=${key}`}>
          ←
          {monthName.toLowerCase()}
        </Link>
        <Link className="day__btn" to={`/day/${dateKey(addDays(day, -1))}`} aria-label="Previous day">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
        </Link>
        <Link className="day__btn" to={`/day/${dateKey(addDays(day, 1))}`} aria-label="Next day">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
        </Link>
        {!sameDay(day, now) && <Link className="day__btn" to={`/day/${dateKey(now)}`}>today</Link>}
      </nav>

      <div className="day__grid">
        <div className="day__left">
          <div className="day__titlewrap">
            <span className="day__echo" aria-hidden="true">{title}</span>
            <h1 className="day__title">
              {title}
              <span className="sr-only">{` ${monthName} ${day.getFullYear()}`}</span>
            </h1>
          </div>
          <div className="day__sub" aria-hidden="true">
            {monthName.toUpperCase()}
            {' '}
            {day.getFullYear()}
            {' '}
            · WEEK
            {' '}
            {isoWeek(day)}
            {sameDay(day, now) ? ' · TODAY' : ''}
          </div>

          {mood.enabled && !isFuture && (
            <div className="day__mood">
              <MoodRing level={entry?.level} size={60} inner label={`Mood: ${entry ? levelWord(entry.level) : 'not logged'}`} />
              <div className="day__moodtext">
                {entry ? (
                  <span className="day__word">{levelWord(entry.level)}</span>
                ) : (
                  <span className="day__word is-empty">not yet</span>
                )}
                {entry?.feelings?.length > 0 && <div className="day__feels">{entry.feelings.join(' · ')}</div>}
              </div>
              <button
                type="button"
                className="day__btn"
                onClick={(e) => setCheckin(e.currentTarget.getBoundingClientRect())}
              >
                {entry ? 'change' : 'log mood'}
              </button>
            </div>
          )}

          {dayNotes.length > 0 && (
            <section className="daynote" aria-labelledby="daynote-title">
              <span className="daynote__fold" aria-hidden="true" />
              <h2 id="daynote-title" className="daynote__label">Day note</h2>
              <ul className="daynote__list">
                {dayNotes.map((n) => (
                  <NoteItem key={n._id} note={n} onEdit={edit} onRemove={remove} paper />
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="day__right">
          {error && <p className="day__error" role="alert">{error}</p>}

          <h2 className="day__label">
            Events ·
            {dayEvents.length}
          </h2>
          {dayEvents.length === 0 && <p className="day__empty">Nothing planned</p>}
          <ul className="devents">
            {dayEvents.map((ev) => {
              const evNotes = notes.filter((n) => n.target === 'event' && n.event === ev._id);
              const canNote = Boolean(calendarsById[ev.calendar]);
              return (
                <li key={ev._id} className="devent">
                  <Link className="devent__row" to={`/events/${ev._id}`}>
                    <span className="devent__time">{timeLabel(ev)}</span>
                    <EventMark category={ev.category} color={eventColor(ev)} />
                    <span className="devent__name">{ev.name}</span>
                    <span className="devent__cal">{calendarsById[ev.calendar]?.name.toLowerCase() || 'invited'}</span>
                  </Link>
                  {evNotes.length > 0 && (
                    <ul className="devent__notes">
                      {evNotes.map((n) => (
                        <NoteItem key={n._id} note={n} onEdit={edit} onRemove={remove} />
                      ))}
                    </ul>
                  )}
                  {canNote && evNotes.length === 0 && (
                    <button type="button" className="day__add" onClick={() => noteOn(ev._id)} aria-label={`Add a note to ${ev.name}`}>
                      + note
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {calendarNotes.length > 0 && (
            <>
              <h2 className="day__label day__label--gap">Calendar notes</h2>
              <ul className="dcals">
                {calendarNotes.map((n) => {
                  const cal = calendarsById[n.calendar];
                  return (
                    <li key={n._id} className="dcal">
                      <span className="dcal__name">
                        <span className="dcal__sq" aria-hidden="true" style={{ background: cal?.color }} />
                        {cal?.name.toLowerCase()}
                      </span>
                      <ul className="dcal__notes">
                        <NoteItem note={n} onEdit={edit} onRemove={remove} />
                      </ul>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          <form className="composer" onSubmit={submit}>
            <div className="composer__scopes">
              <span className="day__label" id="composer-on">Note on</span>
              <div role="group" aria-labelledby="composer-on" className="composer__chips">
                {scopes.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className="composer__chip"
                    aria-pressed={scope === s.id}
                    onClick={() => setScope(s.id)}
                  >
                    {s.ev && <EventMark category={s.ev.category} color={eventColor(s.ev)} />}
                    {s.color && <span className="dcal__sq" aria-hidden="true" style={{ background: s.color }} />}
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="composer__row">
              <label className="sr-only" htmlFor="composer-text">
                Note on
                {scopeLabel}
              </label>
              <input
                ref={inputRef}
                id="composer-text"
                className="composer__input"
                type="text"
                maxLength={2000}
                placeholder="write a note"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="submit" className="composer__add" disabled={saving || !draft.trim()}>add</button>
            </div>
            {formError && <p className="day__error" role="alert">{formError}</p>}
          </form>
        </div>
      </div>

      {checkin && (
        <Popover anchor={checkin} onClose={() => setCheckin(null)} label="Mood" className="popover--paper popover--checkin">
          <MoodCheckIn
            day={day}
            entry={entry || null}
            showDayLink={false}
            onSaved={() => moodRange.reload()}
            onClose={() => setCheckin(null)}
          />
        </Popover>
      )}
    </main>
  );
}

// Одна нотатка: текст, час, змінити / видалити.
function NoteItem({
  note, onEdit, onRemove, paper = false,
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note.text);
  const [busy, setBusy] = useState(false);

  async function save(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      await onEdit(note, text.trim());
      setEditing(false);
    } finally {
      setBusy(false);
    }
  }

  async function del() {
    if (!await confirmDialog({ title: 'Delete this note?' })) return;
    setBusy(true);
    try {
      await onRemove(note);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={`note ${paper ? 'note--paper' : ''}`}>
      {editing ? (
        <form className="note__edit" onSubmit={save}>
          <label className="sr-only" htmlFor={`note-${note._id}`}>Edit note</label>
          <textarea
            id={`note-${note._id}`}
            rows={3}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            // фокус у поле, щойно натиснули «edit»
            autoFocus
          />
          <div className="note__actions">
            <button type="button" onClick={() => { setText(note.text); setEditing(false); }}>cancel</button>
            <button type="submit" disabled={busy || !text.trim()}>save</button>
          </div>
        </form>
      ) : (
        <>
          <p className="note__text">
            <span className="sr-only">Note: </span>
            {note.text}
          </p>
          <div className="note__meta">
            <span>{timeOf(note.updatedAt || note.createdAt)}</span>
            <button type="button" onClick={() => setEditing(true)} disabled={busy}>edit</button>
            <button type="button" onClick={del} disabled={busy}>delete</button>
          </div>
        </>
      )}
    </li>
  );
}

import { useId, useState } from 'react';
import { useTransitionNavigate } from '../../hooks/useTransitionNavigate';
import { createEvent, updateEvent } from '../../api/events';
import { useAuth } from '../../context/AuthContext';
import {
  addDays, addMinutes, dateKey, formatDayShort, parseDateKey, startOfDay, timeKey, toOffsetISO,
  withTime,
} from '../../lib/dates';
import { CATEGORIES, CATEGORY_LABEL } from '../../lib/events';
import {
  REMINDER_OPTIONS, fromReminderMinutes, toReminderMinutes,
} from '../../utils/constants';
import EventMark from '../EventMark';
import EventInvitees from '../EventInvitees';
import { useEventInvitees } from '../../hooks/useEventInvitees';

// Inline create / edit form, opened at the click point, by "+ new event" or N.
// initial.event → edit mode (PATCH).
export default function QuickCreate({
  initial, calendars, defaultCalendarId, onClose, onCreated,
}) {
  const navigate = useTransitionNavigate();
  const { token } = useAuth();
  const uid = useId();
  const editing = initial.event || null;
  const start = editing ? editing.startsAt : initial.start;
  let end = initial.end || addMinutes(start, 60);
  if (editing) end = editing.endsAt > editing.startsAt ? editing.endsAt : addMinutes(start, 60);
  // Keep multi-day length when the start date changes.
  const spanDays = editing
    ? Math.round(
      ((editing.allDay ? editing.lastDay : startOfDay(end)) - startOfDay(start)) / 86400000,
    )
    : 0;

  const [form, setForm] = useState({
    name: editing ? editing.name : '',
    category: editing ? editing.category : 'arrangement',
    date: dateKey(start),
    allDay: editing ? Boolean(editing.allDay) : Boolean(initial.allDay),
    startTime: editing?.allDay ? '09:00' : timeKey(start),
    endTime: editing?.allDay ? '10:00' : timeKey(end),
    calendar: editing ? editing.calendar : pickCalendar(calendars, defaultCalendarId),
    reminder: editing ? fromReminderMinutes(editing.reminderMinutes) : '',
    description: editing?.description ?? '',
    location: editing?.location ?? '',
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const live = useEventInvitees(editing, { onChanged: onCreated });

  const set = (field) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [field]: value }));
  };

  const day = parseDateKey(form.date);
  const hasEnd = form.category === 'arrangement';

  function buildBody() {
    const body = { calendar: form.calendar, category: form.category, name: form.name.trim() };
    if (form.allDay) {
      body.allDay = true;
      body.start = form.date;
      body.end = dateKey(addDays(day, spanDays));
    } else {
      const s = withTime(day, form.startTime);
      body.start = toOffsetISO(s);
      if (hasEnd) {
        let e = withTime(addDays(day, spanDays), form.endTime);
        if (e <= s) e = new Date(e.getTime() + 86400000); // end before start → next day
        body.end = toOffsetISO(e);
      }
    }
    // редагування: опис і місце (місце — лише у зустрічі); надсилаємо, якщо змінилось
    if (editing) {
      const description = form.description.trim();
      if (description !== (editing.description ?? '')) body.description = description;
      const location = form.location.trim();
      if (hasEnd && location !== (editing.location ?? '')) body.location = location;
    }
    const reminderMinutes = toReminderMinutes(form.reminder);
    // створення: лише якщо задано; редагування: лише якщо змінилось (null вимикає)
    const before = editing ? (editing.reminderMinutes ?? null) : null;
    if (reminderMinutes !== before) {
      body.reminderMinutes = reminderMinutes;
    }
    return body;
  }

  function validate() {
    const next = {};
    if (!form.name.trim()) next.name = 'Add a title';
    if (!day) next.start = 'Pick a date';
    if (!form.calendar) next.calendar = 'Pick a calendar';
    return next;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const body = buildBody();
      if (editing && body.calendar === editing.calendar) delete body.calendar;
      const { event: created } = editing
        ? await updateEvent(token, editing._id, body)
        : await createEvent(token, body);
      onCreated?.(created);
      onClose();
    } catch (err) {
      const details = err.details || {};
      const shown = ['name', 'start', 'end', 'calendar', 'reminderMinutes', 'description', 'location'].some((k) => details[k]);
      const other = Object.values(details)[0];
      setErrors({ ...details, form: shown ? '' : other || err.message });
      setSaving(false);
    }
  }

  function moreOptions() {
    const params = new URLSearchParams({
      calendar: form.calendar,
      category: form.category,
      date: form.date,
      allDay: String(form.allDay),
      start: form.startTime,
      end: form.endTime,
    });
    if (form.name.trim()) params.set('name', form.name.trim());
    if (form.reminder) params.set('reminder', form.reminder);
    navigate(`/events/new?${params}`);
  }

  if (calendars.length === 0) {
    return (
      <div className="qc">
        <div className="qc__head">
          <span>NEW EVENT</span>
          <button type="button" className="qc__close" onClick={onClose} aria-label="Close">×</button>
        </div>
        <p className="qc__empty">None of your calendars here can take new events.</p>
      </div>
    );
  }

  return (
    <form className="qc" onSubmit={handleSubmit} noValidate>
      <div className="qc__head">
        <span>
          {editing ? 'EDIT EVENT' : 'NEW EVENT'}
          {day ? ` · ${formatDayShort(day).toUpperCase()}` : ''}
        </span>
        <button type="button" className="qc__close" onClick={onClose} aria-label="Close">×</button>
      </div>

      <label className="sr-only" htmlFor={`${uid}-name`}>Title</label>
      <input
        id={`${uid}-name`}
        className="qc__title"
        value={form.name}
        onChange={set('name')}
        placeholder="Title"
        maxLength={150}
        autoComplete="off"
        aria-invalid={Boolean(errors.name)}
        aria-describedby={errors.name ? `${uid}-name-err` : undefined}
        data-autofocus
      />
      {errors.name && <p id={`${uid}-name-err`} className="qc__error">{errors.name}</p>}

      <fieldset className="qc__field">
        <legend className="qc__label">TYPE</legend>
        <div className="qc__types">
          {CATEGORIES.map((c) => (
            <label key={c} className={`qc__type ${form.category === c ? 'is-on' : ''}`}>
              <input type="radio" name={`${uid}-category`} value={c} checked={form.category === c} onChange={set('category')} />
              <EventMark category={c} />
              {CATEGORY_LABEL[c]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="qc__field">
        <legend className="qc__label">WHEN</legend>
        <div className="qc__when">
          <label className="sr-only" htmlFor={`${uid}-date`}>Date</label>
          <input id={`${uid}-date`} type="date" className="qc__input qc__date" value={form.date} onChange={set('date')} />
          {!form.allDay && (
            <>
              <label className="sr-only" htmlFor={`${uid}-start`}>{hasEnd ? 'Starts' : 'Time'}</label>
              <input id={`${uid}-start`} type="time" className="qc__input qc__input--time" value={form.startTime} onChange={set('startTime')} />
              {hasEnd && (
                <>
                  <span aria-hidden="true">→</span>
                  <label className="sr-only" htmlFor={`${uid}-end`}>Ends</label>
                  <input id={`${uid}-end`} type="time" className="qc__input qc__input--time" value={form.endTime} onChange={set('endTime')} />
                </>
              )}
            </>
          )}
        </div>
        <label className="qc__check">
          <input type="checkbox" checked={form.allDay} onChange={set('allDay')} />
          all day
        </label>
        {(errors.start || errors.end) && <p className="qc__error">{errors.start || errors.end}</p>}
      </fieldset>

      <div className="qc__field">
        <label className="qc__label" htmlFor={`${uid}-cal`}>CALENDAR</label>
        <select id={`${uid}-cal`} className="qc__input qc__select" value={form.calendar} onChange={set('calendar')}>
          {calendars.map((c) => (
            <option key={c._id} value={c._id}>{c.name}</option>
          ))}
        </select>
        {errors.calendar && <p className="qc__error">{errors.calendar}</p>}
      </div>

      {editing && hasEnd && (
        <div className="qc__field">
          <label className="qc__label" htmlFor={`${uid}-location`}>LOCATION</label>
          <input
            id={`${uid}-location`}
            className="qc__input"
            value={form.location}
            onChange={set('location')}
            maxLength={200}
            autoComplete="off"
            aria-invalid={Boolean(errors.location)}
          />
          {errors.location && <p className="qc__error">{errors.location}</p>}
        </div>
      )}

      {editing && (
        <div className="qc__field">
          <label className="qc__label" htmlFor={`${uid}-description`}>DESCRIPTION</label>
          <textarea
            id={`${uid}-description`}
            className="qc__input qc__textarea"
            value={form.description}
            onChange={set('description')}
            maxLength={2000}
            rows={3}
            aria-invalid={Boolean(errors.description)}
          />
          {errors.description && <p className="qc__error">{errors.description}</p>}
        </div>
      )}

      <div className="qc__field">
        <label className="qc__label" htmlFor={`${uid}-reminder`}>EMAIL REMINDER</label>
        <select id={`${uid}-reminder`} className="qc__input qc__select" value={form.reminder} onChange={set('reminder')}>
          {REMINDER_OPTIONS.map((o) => (
            <option key={o.value || 'none'} value={o.value}>{o.label}</option>
          ))}
        </select>
        {errors.reminderMinutes && <p className="qc__error">{errors.reminderMinutes}</p>}
      </div>

      {errors.form && <p className="qc__error" role="alert">{errors.form}</p>}

      {editing && (
        <EventInvitees
          invitees={live.invitees}
          onAdd={live.add}
          onRevoke={live.revoke}
          error={live.error}
        />
      )}

      <div className="qc__actions">
        {!editing && <button type="button" className="btn btn--outline-paper" onClick={moreOptions}>More options</button>}
        <button type="submit" className="btn btn--paper" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  );
}

// Календар за замовчуванням: поточний, якщо в нього можна писати, інакше перший доступний
function pickCalendar(calendars, defaultCalendarId) {
  if (calendars.some((c) => c._id === defaultCalendarId)) return defaultCalendarId;
  return calendars[0]?._id || '';
}

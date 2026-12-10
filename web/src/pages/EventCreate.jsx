import { Link } from 'react-router-dom';

import '../styles/event-form.css';
import DateTimeField from '../components/DateTimeField';
import EventInvitees from '../components/EventInvitees';
import EventMark from '../components/EventMark';
import {
  CALENDAR_COLOR_OPTIONS,
  EVENT_CATEGORIES,
  EVENT_CATEGORY_LABELS,
  REMINDER_OPTIONS,
} from '../utils/constants';
import { useEventForm } from '../hooks/useEventForm';

export default function EventCreate() {
  const {
    values,
    handleChange,
    handleAllDayChange,
    handleSubmit,
    error,
    fieldErrors,
    submitting,
    writableCalendars,
    calendarsLoading,
    calendarsError,
    invitees,
    addDraftInvitee,
    removeDraftInvitee,
    created,
  } = useEventForm();

  const isArrangement = values.category === 'arrangement';
  const calendar = writableCalendars.find((c) => c._id === values.calendar);
  const previewColor = values.color || calendar?.color || 'var(--c-accent)';

  return (
    <main className="event-form">
      <header className="event-form__header">
        <Link to="/">← Back</Link>
        <div className="event-form__titlebar">
          <h1>New event</h1>
          <div className="event-form__types" role="radiogroup" aria-label="Type">
            {EVENT_CATEGORIES.map((category) => (
              <label
                key={category}
                className={`event-form__type ${values.category === category ? 'is-on' : ''}`}
              >
                <input
                  form="event-form"
                  type="radio"
                  name="category"
                  value={category}
                  checked={values.category === category}
                  onChange={handleChange}
                />
                <EventMark category={category} />
                {EVENT_CATEGORY_LABELS[category]}
              </label>
            ))}
          </div>
        </div>
      </header>

      {calendarsLoading && <p>Loading...</p>}

      {calendarsError && (
        <p className="event-form__error" role="alert">
          {calendarsError}
        </p>
      )}

      <form className="event-form__form" id="event-form" onSubmit={handleSubmit} noValidate>
        <div className="event-form__main">
          {error && (
            <p className="event-form__error" role="alert">
              {error}
            </p>
          )}

          <div className="field event-form__wide">
            <label className="field__label" htmlFor="name">
              Title
            </label>
            <input
              className="field__input"
              id="name"
              name="name"
              type="text"
              placeholder="Event name"
              value={values.name}
              onChange={handleChange}
              required
            />
            {fieldErrors.name && (
              <span className="field__error">{fieldErrors.name}</span>
            )}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="start">
              {isArrangement ? 'Start' : 'Date'}
            </label>
            <DateTimeField
              id="start"
              name="start"
              value={values.start}
              onChange={handleChange}
              allDay={values.allDay}
            />
            {fieldErrors.start && (
              <span className="field__error">{fieldErrors.start}</span>
            )}
          </div>

          {isArrangement && (
            <div className="field">
              <label className="field__label" htmlFor="end">
                End
              </label>
              <DateTimeField
                id="end"
                name="end"
                value={values.end}
                onChange={handleChange}
                allDay={values.allDay}
              />
              {fieldErrors.end && (
                <span className="field__error">{fieldErrors.end}</span>
              )}
            </div>
          )}

          <label className="checkbox event-form__wide">
            <input
              className="checkbox__input"
              type="checkbox"
              name="allDay"
              checked={values.allDay}
              onChange={handleAllDayChange}
            />
            <span className="checkbox__label">All day</span>
          </label>

          <div className="field">
            <label className="field__label" htmlFor="calendar">
              Calendar
            </label>
            <select
              className="field__input"
              id="calendar"
              name="calendar"
              value={values.calendar}
              onChange={handleChange}
              required
            >
              {writableCalendars.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </select>
            {fieldErrors.calendar && (
              <span className="field__error">{fieldErrors.calendar}</span>
            )}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="reminder">
              Email reminder
            </label>
            <select
              className="field__input"
              id="reminder"
              name="reminder"
              value={values.reminder}
              onChange={handleChange}
            >
              {REMINDER_OPTIONS.map((option) => (
                <option key={option.value || 'none'} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {fieldErrors.reminderMinutes && (
              <span className="field__error">{fieldErrors.reminderMinutes}</span>
            )}
          </div>

          <fieldset className="field event-form__colors event-form__wide">
            <legend className="field__label">Event color</legend>
            <div className="event-form__swatches">
              {[{ value: '', label: 'Calendar color' }, ...CALENDAR_COLOR_OPTIONS].map((option) => (
                <label
                  key={option.value || 'calendar'}
                  className={`event-form__swatch ${values.color === option.value ? 'is-on' : ''}`}
                  style={{ '--swatch': option.value || calendar?.color || 'transparent' }}
                  title={option.label}
                >
                  <input
                    type="radio"
                    name="color"
                    value={option.value}
                    checked={values.color === option.value}
                    onChange={handleChange}
                  />
                  <span className="sr-only">{option.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="field event-form__wide">
            <label className="field__label" htmlFor="description">
              Description
            </label>
            <textarea
              className="field__input"
              id="description"
              name="description"
              rows={3}
              value={values.description}
              onChange={handleChange}
            />
            {fieldErrors.description && (
              <span className="field__error">{fieldErrors.description}</span>
            )}
          </div>

          {isArrangement && (
            <div className="field event-form__wide">
              <label className="field__label" htmlFor="location">
                Location
              </label>
              <input
                className="field__input"
                id="location"
                name="location"
                type="text"
                placeholder="Where?"
                value={values.location}
                onChange={handleChange}
              />
              {fieldErrors.location && (
                <span className="field__error">{fieldErrors.location}</span>
              )}
            </div>
          )}
        </div>

        <aside className="event-form__side">
          <EventInvitees
            invitees={invitees}
            onAdd={addDraftInvitee}
            onRevoke={removeDraftInvitee}
            disabled={Boolean(created)}
          />

          <section className="event-form__preview" aria-label="Preview">
            <p className="event-form__preview-label">Preview</p>
            <div className="event-form__card">
              <p className="event-form__when">{previewWhen(values)}</p>
              <p className="event-form__name">{values.name.trim() || 'Untitled'}</p>
              <p className="event-form__meta">
                <EventMark category={values.category} color={previewColor} />
                {EVENT_CATEGORY_LABELS[values.category]}
                {calendar && ` · ${calendar.name}`}
                {invitees.length > 0 && ` · ${invitees.length} guest${invitees.length > 1 ? 's' : ''}`}
              </p>
            </div>
          </section>
        </aside>

        {created && (
          <div className="event-form__notice" role="alert">
            <p>Event created, but some invitations were not sent:</p>
            <ul>
              {created.failures.map((f) => (
                <li key={f.email}>
                  {f.email}
                  :
                  {f.message}
                </li>
              ))}
            </ul>
            <Link to={`/events/${created.id}/edit`}>Open the event</Link>
            <Link to="/">Done</Link>
          </div>
        )}

        <div className="event-form__bar">
          <Link className="button button--secondary" to="/">
            Cancel
          </Link>
          <button
            className="button"
            type="submit"
            disabled={
              submitting || writableCalendars.length === 0 || Boolean(created)
            }
          >
            {submitting ? 'Creating…' : 'Create event'}
          </button>
        </div>
      </form>
    </main>
  );
}

const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

// "WED 18 NOV · 15:00–16:30" from the form values
function previewWhen({
  start, end, allDay, category,
}) {
  if (!start) return 'Pick a date';
  const s = new Date(allDay ? `${start}T00:00` : start);
  if (Number.isNaN(s.getTime())) return 'Pick a date';
  const day = `${DOW[s.getDay()]} ${s.getDate()} ${MON[s.getMonth()]}`;
  if (allDay) return `${day} · all day`;
  const time = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const e = end ? new Date(end) : null;
  if (category === 'arrangement' && e && !Number.isNaN(e.getTime()) && e > s) return `${day} · ${time(s)}–${time(e)}`;
  return `${day} · ${time(s)}`;
}

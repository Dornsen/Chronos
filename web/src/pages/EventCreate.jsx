import { Link } from "react-router-dom";

import "../styles/event-form.css";
import DateTimeField from "../components/DateTimeField";
import EventInvitees from "../components/EventInvitees";
import { EVENT_CATEGORIES } from "../utils/constants";
import { useEventForm } from "../hooks/useEventForm";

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

  const isArrangement = values.category === "arrangement";

  return (
    <main className="event-form">
      <header className="event-form__header">
        <Link to="/">← Back</Link>
        <h1>New event</h1>
      </header>

      {calendarsLoading && <p>Loading...</p>}

      {calendarsError && (
        <p className="event-form__error" role="alert">
          {calendarsError}
        </p>
      )}

      <form className="event-form__form" onSubmit={handleSubmit} noValidate>
        {error && (
          <p className="event-form__error" role="alert">
            {error}
          </p>
        )}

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
            {writableCalendars.map((calendar) => (
              <option key={calendar._id} value={calendar._id}>
                {calendar.name}
              </option>
            ))}
          </select>
          {fieldErrors.calendar && (
            <span className="field__error">{fieldErrors.calendar}</span>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="category">
            Category
          </label>
          <select
            className="field__input"
            id="category"
            name="category"
            value={values.category}
            onChange={handleChange}
            required
          >
            {EVENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          {fieldErrors.category && (
            <span className="field__error">{fieldErrors.category}</span>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="name">
            Name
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

        <label className="checkbox">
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
          <label className="field__label" htmlFor="start">
            {isArrangement ? "Start" : "Date"}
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
          <>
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

            <div className="field">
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
          </>
        )}

        <EventInvitees
          invitees={invitees}
          onAdd={addDraftInvitee}
          onRevoke={removeDraftInvitee}
          disabled={Boolean(created)}
        />

        {created && (
          <div className="event-form__notice" role="alert">
            <p>Event created, but some invitations were not sent:</p>
            <ul>
              {created.failures.map((f) => (
                <li key={f.email}>
                  {f.email}: {f.message}
                </li>
              ))}
            </ul>
            <Link to={`/events/${created.id}/edit`}>Open the event</Link>
            <Link to="/">Done</Link>
          </div>
        )}

        <button
          className="button"
          type="submit"
          disabled={
            submitting || writableCalendars.length === 0 || Boolean(created)
          }
        >
          {submitting ? "Creating…" : "Create event"}
        </button>
      </form>
    </main>
  );
}
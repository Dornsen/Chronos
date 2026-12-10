import { Link } from 'react-router-dom';

import '../styles/calendars.css';
import { useCalendars } from '../hooks/useCalendars';
import { calendarTag } from '../utils/calendars';

export default function Calendars() {
  const {
    calendars, loading, error, reload,
  } = useCalendars({ live: true });

  return (
    <main className="calendars">
      <header className="calendars__header">
        <h1>My calendars</h1>

        <Link className="btn btn--outline" to="/calendars/new">
          + new calendar
        </Link>
      </header>

      {loading && <p>Loading...</p>}

      {error && (
        <p className="calendars__error" role="alert">
          {error}
          {' '}
          <button type="button" onClick={reload}>
            Try again
          </button>
        </p>
      )}

      {!loading && !error && calendars.length === 0 && (
        <p>No calendars yet. Create your first one with “+ new calendar”.</p>
      )}

      <ul className="calendars__list">
        {calendars.map((calendar) => (
          <li className="calendar-item" key={calendar._id}>
            <Link className="calendar-item__link" to={`/calendars/${calendar._id}`}>
              <span
                className="calendar-item__color"
                style={{ '--calendar-color': calendar.color }}
                aria-hidden="true"
              />
              <span className="calendar-item__name">{calendar.name}</span>
              <span className="calendar-item__role">{calendar.role}</span>
              {calendarTag(calendar) && (
                <span className="calendar-item__badge">{calendarTag(calendar)}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import "../styles/calendars.css";
import CalendarCreateForm from "../components/CalendarCreateForm";
import { useCalendars } from "../hooks/useCalendars";
import { calendarTag } from "../utils/calendars";

export default function Calendars() {
  const navigate = useNavigate();
  const { calendars, loading, error, create, reload } = useCalendars();
  const [creating, setCreating] = useState(false);

  async function handleCreate(body) {
    const calendar = await create(body);
    navigate(`/calendars/${calendar._id}`);
  }

  return (
    <main className="calendars">
      <header className="calendars__header">
        <h1>My calendars</h1>

        <button
          className="button"
          type="button"
          aria-expanded={creating}
          onClick={() => setCreating((value) => !value)}
        >
          {creating ? "Cancel" : "+ New calendar"}
        </button>
      </header>

      {creating && (
        <section className="calendars__create">
          <CalendarCreateForm onCreate={handleCreate} />
        </section>
      )}

      {loading && <p>Loading...</p>}

      {error && (
        <p className="calendars__error" role="alert">
          {error}{" "}
          <button type="button" onClick={reload}>
            Try again
          </button>
        </p>
      )}

      {!loading && !error && calendars.length === 0 && (
        <p>No calendars yet. Create your first one with “+ New calendar”.</p>
      )}

      <ul className="calendars__list">
        {calendars.map((calendar) => (
          <li className="calendar-item" key={calendar._id}>
            <Link className="calendar-item__link" to={`/calendars/${calendar._id}`}>
              <span
                className="calendar-item__color"
                style={{ "--calendar-color": calendar.color }}
                aria-hidden="true"
              ></span>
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
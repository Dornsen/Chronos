import { useState } from "react";
import { Link } from "react-router-dom";

import CalendarCreateForm from "./CalendarCreateForm";
import { calendarTag } from "../utils/calendars";

export default function CalendarSidebar({
  calendars,
  activeId,
  loading,
  error,
  onCreate,
}) {
  const [creating, setCreating] = useState(false);

  return (
    <aside className="calendar-sidebar" aria-label="My calendars">
      <h2 className="calendar-sidebar__title">My calendars</h2>

      {loading && <p className="calendar-sidebar__status">Loading...</p>}

      {error && (
        <p className="calendar-sidebar__error" role="alert">
          {error}
        </p>
      )}

      <ul className="calendar-sidebar__list">
        {calendars.map((calendar) => (
          <li className="calendar-sidebar__item" key={calendar._id}>
            <Link
              className="calendar-sidebar__link"
              to={`/calendars/${calendar._id}`}
              aria-current={calendar._id === activeId ? "page" : undefined}
            >
              {/* --calendar-color — для CSS: background: var(--calendar-color) */}
              <span
                className="calendar-sidebar__color"
                style={{ "--calendar-color": calendar.color }}
                aria-hidden="true"
              ></span>
              <span className="calendar-sidebar__name">{calendar.name}</span>
              <span className="calendar-sidebar__tag">
                {calendarTag(calendar)}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <button
        className="calendar-sidebar__new"
        type="button"
        aria-expanded={creating}
        onClick={() => setCreating((value) => !value)}
      >
        + New calendar
      </button>

      {creating && (
        <CalendarCreateForm
          onCreate={async (body) => {
            await onCreate(body);
            setCreating(false);
          }}
        />
      )}

      <p className="calendar-sidebar__hint">
        Calendars are folders: open one to see only its events, or keep all of
        them on the grid.
      </p>
    </aside>
  );
}
import { useState } from "react";
import { Link } from "react-router-dom";
import { deleteEvent, updateEvent } from "../../api/calendar";
import { whenLabel } from "../../lib/events";

const TYPE_LABEL = { arrangement: "EVENT", reminder: "REMINDER", task: "TASK" };

// Event details card: side panel in week view, popover in month view.
export default function EventPreview({ event, calendarName, onClose, onChanged, onEdit }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleDelete() {
    setBusy(true);
    setError("");
    try {
      await deleteEvent(event._id);
      onChanged?.({ deleted: event._id });
      onClose?.();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function toggleDone() {
    setBusy(true);
    setError("");
    try {
      await updateEvent(event._id, { done: !event.done });
      onChanged?.({ updated: event._id });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const titleId = `preview-title-${event._id}`;

  return (
    <article className="preview" aria-labelledby={titleId}>
      <div className="preview__glow" aria-hidden="true" />
      <header className="preview__top">
        <span>{TYPE_LABEL[event.category]}</span>
        <span className="preview__cal">
          {calendarName && calendarName.toUpperCase()}
          {onClose && (
            <button type="button" className="preview__close" onClick={onClose} aria-label="Close">
              ×
            </button>
          )}
        </span>
      </header>

      <div className="preview__title-wrap">
        <div className="preview__echo" aria-hidden="true">{event.name}</div>
        <h2 id={titleId} className="preview__title">
          <span className={event.category === "task" && event.done ? "is-done" : ""}>{event.name}</span>
        </h2>
        <div className="preview__echo preview__echo--below" aria-hidden="true">{event.name}</div>
      </div>

      <div className="preview__body">
        {event.description && <p className="preview__note">{event.description}</p>}
        {event.location && <p className="preview__note">{event.location}</p>}
        <div className="preview__when">{whenLabel(event)}</div>

        {event.category === "task" && event.canMarkDone && (
          <label className="preview__done">
            <input type="checkbox" checked={Boolean(event.done)} onChange={toggleDone} disabled={busy} />
            done
          </label>
        )}

        {error && <p className="preview__error" role="alert">{error}</p>}

        {event.canEdit && !confirming && (
          <div className="preview__actions">
            {onEdit ? (
              <button type="button" className="btn btn--outline-paper" onClick={() => onEdit(event)}>edit</button>
            ) : (
              <Link className="btn btn--outline-paper" to={`/events/${event._id}/edit`}>edit</Link>
            )}
            <button type="button" className="btn btn--paper" onClick={() => setConfirming(true)}>
              delete
            </button>
          </div>
        )}
        {event.canEdit && confirming && (
          <div className="preview__actions" role="group" aria-label="Delete this event?">
            <button type="button" className="btn btn--outline-paper" onClick={() => setConfirming(false)} disabled={busy}>
              keep
            </button>
            <button type="button" className="btn btn--paper" onClick={handleDelete} disabled={busy} data-autofocus>
              {busy ? "deleting…" : "yes, delete"}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

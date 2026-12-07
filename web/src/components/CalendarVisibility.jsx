export default function CalendarVisibility({
  calendar,
  onToggleHidden,
  onDelete,
  error,
}) {
  const canHide = !calendar.isMain;
  const canDelete =
    calendar.role === "owner" && !calendar.isMain && !calendar.isHolidays;

  return (
    <section className="visibility">
      <h2 className="visibility__title">Visibility</h2>

      {error && (
        <p className="visibility__error" role="alert">
          {error}
        </p>
      )}

      <div className="visibility__actions">
        <button
          className="button button--secondary"
          type="button"
          onClick={onToggleHidden}
          disabled={!canHide}
        >
          {calendar.hidden ? "Show calendar" : "Hide calendar"}
        </button>

        {!calendar.isHolidays && (
        <button
          className="button button--danger"
          type="button"
          onClick={onDelete}
          disabled={!canDelete}
        >
          Delete calendar
        </button>
        )}
      </div>

      {calendar.isMain && (
        <p className="visibility__note">
          The main calendar can be renamed, but never hidden or deleted.
        </p>
      )}
    </section>
  );
}
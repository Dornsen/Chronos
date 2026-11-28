import { useCalendarPersonalForm } from "../hooks/useCalendarForms";

export default function CalendarPersonalForm({ calendar, onUpdateMine }) {
  const {
    values,
    handleChange,
    handleSubmit,
    error,
    fieldErrors,
    submitting,
    saved,
    canHide,
  } = useCalendarPersonalForm(calendar, onUpdateMine);

  return (
    <form className="calendar-form" onSubmit={handleSubmit} noValidate>
      {error && (
        <p className="calendar-form__error" role="alert">
          {error}
        </p>
      )}

      <label className="checkbox">
        <input
          className="checkbox__input"
          type="checkbox"
          name="hidden"
          checked={values.hidden}
          onChange={handleChange}
          disabled={!canHide}
        />
        <span className="checkbox__label">
          Hide this calendar{!canHide && " (main calendar cannot be hidden)"}
        </span>
      </label>

      <label className="checkbox">
        <input
          className="checkbox__input"
          type="checkbox"
          name="useOwnColor"
          checked={values.useOwnColor}
          onChange={handleChange}
        />
        <span className="checkbox__label">Use my own color for my events</span>
      </label>

      {values.useOwnColor && (
        <div className="field">
          <label className="field__label" htmlFor="personal-color">
            Event color
          </label>
          <input
            className="field__input"
            id="personal-color"
            name="eventColor"
            type="color"
            value={values.eventColor}
            onChange={handleChange}
          />
          {fieldErrors.eventColor && (
            <span className="field__error">{fieldErrors.eventColor}</span>
          )}
        </div>
      )}

      <button className="button" type="submit" disabled={submitting}>
        {submitting ? "Saving…" : "Save"}
      </button>

      {saved && <p className="calendar-form__saved">Saved</p>}
    </form>
  );
}
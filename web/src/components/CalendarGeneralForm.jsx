import { useCalendarGeneralForm } from '../hooks/useCalendarForms';
import { CALENDAR_COLOR_OPTIONS } from '../utils/constants';

export default function CalendarGeneralForm({ calendar, onUpdate }) {
  const {
    values,
    handleChange,
    handleSubmit,
    error,
    fieldErrors,
    submitting,
    saved,
    canEdit,
    nameLocked,
  } = useCalendarGeneralForm(calendar, onUpdate);

  const isCustomColor = !CALENDAR_COLOR_OPTIONS.some(
    (option) => option.value === values.color,
  );

  return (
    <form className="calendar-form" onSubmit={handleSubmit} noValidate>
      {error && (
        <p className="calendar-form__error" role="alert">
          {error}
        </p>
      )}

      {!canEdit && (
        <p className="calendar-form__hint">Only the owner can change these.</p>
      )}

      <fieldset className="calendar-form__fields" disabled={!canEdit}>
        <div className="field">
          <label className="field__label" htmlFor="general-name">
            Name
          </label>
          <input
            className="field__input"
            id="general-name"
            name="name"
            type="text"
            value={values.name}
            onChange={handleChange}
            disabled={nameLocked}
            required
          />
          {fieldErrors.name && (
            <span className="field__error">{fieldErrors.name}</span>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="general-description">
            Description
          </label>
          <textarea
            className="field__input"
            id="general-description"
            name="description"
            rows={3}
            value={values.description}
            onChange={handleChange}
            disabled={nameLocked}
          />
          {fieldErrors.description && (
            <span className="field__error">{fieldErrors.description}</span>
          )}
        </div>

        <div className="field">
          <span className="field__label" id="general-color-label">
            Color
          </span>

          <div
            className="swatches"
            role="radiogroup"
            aria-labelledby="general-color-label"
          >
            {CALENDAR_COLOR_OPTIONS.map((option) => (
              <label className="swatch" key={option.value} title={option.label}>
                <input
                  className="swatch__input"
                  type="radio"
                  name="color"
                  value={option.value}
                  checked={values.color === option.value}
                  onChange={handleChange}
                />
                {}
                <span
                  className="swatch__color"
                  style={{ '--swatch-color': option.value }}
                />
                <span className="swatch__label">{option.label}</span>
              </label>
            ))}

            {/* "+" is a custom color */}
            <label
              className="swatch swatch--custom"
              data-active={isCustomColor}
              title="Custom color"
            >
              <input
                className="swatch__input"
                type="color"
                name="color"
                value={values.color}
                onChange={handleChange}
              />
              <span className="swatch__plus" aria-hidden="true">
                +
              </span>
              <span className="swatch__label">Custom color</span>
            </label>
          </div>

          {fieldErrors.color && (
            <span className="field__error">{fieldErrors.color}</span>
          )}
        </div>

        {/* "Theme when opened": the backend has no such field yet */}
      </fieldset>

      {canEdit && (
        <button className="button" type="submit" disabled={submitting}>
          {submitting ? 'Saving…' : 'Save'}
        </button>
      )}

      {saved && <p className="calendar-form__saved">Saved</p>}
    </form>
  );
}

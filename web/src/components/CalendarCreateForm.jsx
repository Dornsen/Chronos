import { useCalendarCreateForm } from '../hooks/useCalendarForms';

export default function CalendarCreateForm({ onCreate }) {
  const {
    values, handleChange, handleSubmit, error, fieldErrors, submitting,
  } = useCalendarCreateForm(onCreate);

  return (
    <form className="calendar-form" onSubmit={handleSubmit} noValidate>
      {error && (
        <p className="calendar-form__error" role="alert">
          {error}
        </p>
      )}

      <div className="field">
        <label className="field__label" htmlFor="new-name">
          Name
        </label>
        <input
          className="field__input"
          id="new-name"
          name="name"
          type="text"
          placeholder="Calendar name"
          value={values.name}
          onChange={handleChange}
          required
        />
        {fieldErrors.name && (
          <span className="field__error">{fieldErrors.name}</span>
        )}
      </div>

      <div className="field">
        <label className="field__label" htmlFor="new-description">
          Description
        </label>
        <textarea
          className="field__input"
          id="new-description"
          name="description"
          rows={2}
          value={values.description}
          onChange={handleChange}
        />
        {fieldErrors.description && (
          <span className="field__error">{fieldErrors.description}</span>
        )}
      </div>

      <div className="field">
        <label className="field__label" htmlFor="new-color">
          Color
        </label>
        <input
          className="field__input"
          id="new-color"
          name="color"
          type="color"
          value={values.color}
          onChange={handleChange}
        />
        {fieldErrors.color && (
          <span className="field__error">{fieldErrors.color}</span>
        )}
      </div>

      <button className="button" type="submit" disabled={submitting}>
        {submitting ? 'Creating…' : 'Create calendar'}
      </button>
    </form>
  );
}

import { Link } from "react-router-dom";

import "../styles/settings.css";
import { useProfileForm } from "../hooks/useProfileForm";
import { getInitials } from "../utils/calendars";

export default function Settings() {
  const {
    values,
    handleChange,
    handleSubmit,
    error,
    fieldErrors,
    submitting,
    saved,
    dirty,
    user,
  } = useProfileForm();

  const avatarUrl = values.avatar.trim();

  return (
    <main className="settings">
      <header className="settings__header">
        <Link to="/">← Back</Link>
        <h1 className="settings__title">Settings</h1>
      </header>

      <form className="settings__form" onSubmit={handleSubmit} noValidate>
        <h2 className="settings__subtitle">Profile</h2>

        {error && (
          <p className="settings__error" role="alert">
            {error}
          </p>
        )}

        <div className="settings__avatar">
          {avatarUrl ? (
            <img className="settings__avatar-img" src={avatarUrl} alt="" />
          ) : (
            <span className="settings__avatar-initials" aria-hidden="true">
              {getInitials(values.name)}
            </span>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="profile-name">
            Name
          </label>
          <input
            className="field__input"
            id="profile-name"
            name="name"
            type="text"
            autoComplete="name"
            value={values.name}
            onChange={handleChange}
            required
          />
          {fieldErrors.name && (
            <span className="field__error">{fieldErrors.name}</span>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="profile-login">
            Login
          </label>
          <input
            className="field__input"
            id="profile-login"
            name="login"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={values.login}
            onChange={handleChange}
          />
          {fieldErrors.login && (
            <span className="field__error">{fieldErrors.login}</span>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="profile-email">
            Email
          </label>
          <input
            className="field__input"
            id="profile-email"
            type="email"
            value={user?.email ?? ""}
            readOnly
          />
        </div>

        <div className="field">
          <label className="field__label" htmlFor="profile-region">
            Country code
          </label>
          <input
            className="field__input"
            id="profile-region"
            name="region"
            type="text"
            maxLength={2}
            autoCapitalize="characters"
            value={values.region}
            onChange={handleChange}
          />
          <span className="field__note-text">
            Changing the country replaces your holidays calendar.
          </span>
          {fieldErrors.region && (
            <span className="field__error">{fieldErrors.region}</span>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="profile-avatar">
            Avatar link
          </label>
          <input
            className="field__input"
            id="profile-avatar"
            name="avatar"
            type="url"
            placeholder="https://…"
            value={values.avatar}
            onChange={handleChange}
          />
          {fieldErrors.avatar && (
            <span className="field__error">{fieldErrors.avatar}</span>
          )}
        </div>

        <button
          className="button"
          type="submit"
          disabled={submitting || !dirty}
        >
          {submitting ? "Saving…" : "Save"}
        </button>

        {saved && <p className="settings__saved">Saved</p>}
      </form>
    </main>
  );
}
import { Link } from 'react-router-dom';

import '../styles/settings.css';
import { useProfileForm } from '../hooks/useProfileForm';
import { useDeleteAccountForm, usePasswordForm } from '../hooks/useAccountForms';
import { getInitials } from '../utils/calendars';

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

  const password = usePasswordForm();
  const removal = useDeleteAccountForm();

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
            value={user?.email ?? ''}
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
          {submitting ? 'Saving…' : 'Save'}
        </button>

        {saved && <p className="settings__saved">Saved</p>}
      </form>

      <form className="settings__form" onSubmit={password.handleSubmit} noValidate>
        <h2 className="settings__subtitle">Password</h2>

        {password.error && !Object.keys(password.fieldErrors).length && (
          <p className="settings__error" role="alert">
            {password.error}
          </p>
        )}

        <div className="field">
          <label className="field__label" htmlFor="current-password">
            Current password
          </label>
          <input
            className="field__input"
            id="current-password"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            value={password.values.currentPassword}
            onChange={password.handleChange}
            aria-invalid={Boolean(password.fieldErrors.currentPassword)}
            aria-describedby={password.fieldErrors.currentPassword ? 'current-password-error' : undefined}
          />
          {password.fieldErrors.currentPassword && (
            <span className="field__error" id="current-password-error">
              {password.fieldErrors.currentPassword}
            </span>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="new-password">
            New password
          </label>
          <input
            className="field__input"
            id="new-password"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={password.values.newPassword}
            onChange={password.handleChange}
            aria-invalid={Boolean(password.fieldErrors.newPassword)}
            aria-describedby={password.fieldErrors.newPassword ? 'new-password-error' : undefined}
          />
          {password.fieldErrors.newPassword && (
            <span className="field__error" id="new-password-error">
              {password.fieldErrors.newPassword}
            </span>
          )}
        </div>

        <button
          className="button"
          type="submit"
          disabled={password.submitting
            || !password.values.currentPassword || !password.values.newPassword}
        >
          {password.submitting ? 'Saving…' : 'Change password'}
        </button>

        {password.saved && <p className="settings__saved" role="status">Password changed</p>}
      </form>

      <form
        className="settings__form settings__form--danger"
        onSubmit={removal.handleSubmit}
        noValidate
      >
        <h2 className="settings__subtitle">Delete account</h2>

        {removal.error && !Object.keys(removal.fieldErrors).length && (
          <p className="settings__error" role="alert">
            {removal.error}
          </p>
        )}

        <div className="field">
          <label className="field__label" htmlFor="delete-password">
            Password
          </label>
          <input
            className="field__input"
            id="delete-password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={removal.values.password}
            onChange={removal.handleChange}
            aria-invalid={Boolean(removal.fieldErrors.password)}
            aria-describedby={removal.fieldErrors.password ? 'delete-password-error' : undefined}
          />
          {removal.fieldErrors.password && (
            <span className="field__error" id="delete-password-error">
              {removal.fieldErrors.password}
            </span>
          )}
        </div>

        <button
          className="button button--danger"
          type="submit"
          disabled={removal.submitting || !removal.values.password}
        >
          {removal.submitting ? 'Deleting…' : 'Delete account'}
        </button>
      </form>
    </main>
  );
}

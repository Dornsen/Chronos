import { NavLink } from 'react-router-dom';

import '../styles/auth.css';
import AuthArt from '../components/AuthArt';
import VerifyEmailNotice from '../components/VerifyEmailNotice';
import { useRegisterForm } from '../hooks/useRegisterForm';

// Invite data. There is no endpoint yet, so null (a normal sign-up).
const invite = null;

export default function Register() {
  const {
    values,
    handleChange,
    handleSubmit,
    error,
    fieldErrors,
    submitting,
    showPassword,
    toggleShowPassword,
    pendingVerification,
  } = useRegisterForm({ invite });

  return (
    <main className="auth">
      <section className="auth__hero">
        <AuthArt />
        <div className="auth__intro">
          <h1 className="auth__title">
            <span className="auth__title-accent">Time,</span>
            <br />
            <span>in focus.</span>
          </h1>
          <p className="auth__subtitle">
            Calendars for what matters now. Everything else waits, softly
            blurred.
          </p>
        </div>
      </section>

      <section className="auth__panel">
        <nav className="auth__tabs" aria-label="Authentication">
          <NavLink to="/login" className="auth__tab">
            Sign in
          </NavLink>
          <NavLink to="/register" className="auth__tab">
            Create account
          </NavLink>
        </nav>

        {pendingVerification ? (
          <div className="auth-form">
            <h2 className="auth-form__title">Check your email</h2>
            <VerifyEmailNotice
              variant="card"
              login={pendingVerification.login}
              email={pendingVerification.email}
            />
          </div>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <h2 className="auth-form__title">
              {invite ? `Join ${invite.workspace}` : 'Create account'}
            </h2>
            <p className="auth-form__hint">
              {invite
                ? `${invite.inviter} invited you · ${invite.role}`
                : 'Start planning your week in focus.'}
            </p>

            {error && (
            <p className="auth-form__error" role="alert">
              {error}
            </p>
            )}

            <div className="field">
              <label className="field__label" htmlFor="email">
                Email
              </label>
              <div className="field__control">
                <input
                  className="field__input"
                  id="email"
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  autoComplete="email"
                  value={values.email}
                  onChange={handleChange}
                  readOnly={Boolean(invite)}
                  required
                />
                {invite && <span className="field__note">from invite</span>}
              </div>
              {fieldErrors.email && (
              <span className="field__error">{fieldErrors.email}</span>
              )}
            </div>

            <div className="field">
              <label className="field__label" htmlFor="login">
                Login
              </label>
              <input
                className="field__input"
                id="login"
                name="login"
                type="text"
                placeholder="your_login"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={30}
                value={values.login}
                onChange={handleChange}
                required
              />
              {fieldErrors.login && (
              <span className="field__error">{fieldErrors.login}</span>
              )}
            </div>

            <div className="field">
              <label className="field__label" htmlFor="name">
                Name
              </label>
              <input
                className="field__input"
                id="name"
                name="name"
                type="text"
                placeholder="Your name"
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
              <label className="field__label" htmlFor="password">
                Password
              </label>
              <div className="field__control">
                <input
                  className="field__input"
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••••••"
                  autoComplete="new-password"
                  value={values.password}
                  onChange={handleChange}
                  required
                />
                <button
                  className="field__toggle"
                  type="button"
                  onClick={toggleShowPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  ◐
                </button>
              </div>
              {fieldErrors.password && (
              <span className="field__error">{fieldErrors.password}</span>
              )}
            </div>

            <div className="field">
              <label className="field__label" htmlFor="region">
                Region
              </label>
              <input
                className="field__input"
                id="region"
                name="region"
                type="text"
                placeholder="UA"
                maxLength={2}
                value={values.region}
                onChange={handleChange}
                required
              />
              {fieldErrors.region && (
              <span className="field__error">{fieldErrors.region}</span>
              )}
            </div>

            <button className="button" type="submit" disabled={submitting}>
              {submitting && 'Creating account…'}
              {!submitting && (invite ? 'Create account & join →' : 'Create account →')}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}

import { Link, NavLink } from "react-router-dom";

import "../styles/auth.css";
import AuthArt from "../components/AuthArt";
import { useLoginForm } from "../hooks/useLoginForm";

export default function Login() {
  const {
    values,
    handleChange,
    handleSubmit,
    error,
    fieldErrors,
    submitting,
    showPassword,
    toggleShowPassword,
  } = useLoginForm();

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

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <h2 className="auth-form__title">Welcome back</h2>
          <p className="auth-form__hint">Sign in to see this week in focus.</p>

          {error && (
            <p className="auth-form__error" role="alert">
              {error}
            </p>
          )}

          <div className="field">
            <label className="field__label" htmlFor="login">
              Login or email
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
              value={values.login}
              onChange={handleChange}
              required
            />
            {fieldErrors.login && (
              <span className="field__error">{fieldErrors.login}</span>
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
                type={showPassword ? "text" : "password"}
                placeholder="••••••••••••"
                autoComplete="current-password"
                value={values.password}
                onChange={handleChange}
                required
              />
              <button
                className="field__toggle"
                type="button"
                onClick={toggleShowPassword}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
              >
                ◐
              </button>
            </div>
            {fieldErrors.password && (
              <span className="field__error">{fieldErrors.password}</span>
            )}
          </div>

          <div className="auth-form__row">
            <label className="checkbox">
              <input
                className="checkbox__input"
                type="checkbox"
                name="remember"
                checked={values.remember}
                onChange={handleChange}
              />
              <span className="checkbox__label">Keep me signed in</span>
            </label>

            <Link className="auth-form__link" to="/forgot-password">
              Forgot password?
            </Link>
          </div>

          <button className="button" type="submit" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign in →"}
          </button>
        </form>
      </section>
    </main>
  );
}
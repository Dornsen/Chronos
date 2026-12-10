import { useInviteForm } from '../hooks/useInviteForm';
import { ACCESS_LABELS } from '../utils/constants';

export default function InviteForm({ onInvite }) {
  const form = useInviteForm(onInvite);

  const { email: emailError, role: roleError } = form.fieldErrors;
  const generalError = form.error && !emailError && !roleError;

  return (
    <form className="invite-form" onSubmit={form.handleSubmit} noValidate>
      <input
        className="field__input invite-form__email"
        type="email"
        name="email"
        placeholder="name@example.com"
        aria-label="Invite by email"
        autoComplete="off"
        value={form.values.email}
        onChange={form.handleChange}
      />

      <select
        className="field__input invite-form__access"
        name="role"
        aria-label="Access level"
        value={form.values.role}
        onChange={form.handleChange}
      >
        <option value="editor">{ACCESS_LABELS.editor}</option>
        <option value="viewer">{ACCESS_LABELS.viewer}</option>
      </select>

      <button className="button" type="submit" disabled={form.submitting}>
        {form.submitting ? 'Inviting…' : 'Invite'}
      </button>

      {emailError && (
        <span className="field__error invite-form__error">{emailError}</span>
      )}
      {roleError && (
        <span className="field__error invite-form__error">{roleError}</span>
      )}
      {generalError && (
        <span className="field__error invite-form__error" role="alert">
          {form.error}
        </span>
      )}

      {form.saved && (
        <span className="invite-form__note" role="status">
          {form.emailSent
            ? 'Person added. We sent them an email.'
            : 'Person added, but the email could not be sent.'}
        </span>
      )}
    </form>
  );
}

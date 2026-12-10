import { useState } from 'react';
import { Link } from 'react-router-dom';

import { resendVerification } from '../api/auth';
import Enso from './Enso';

// "Confirm your email" with a resend button.
// login: login or email of the account; email: shown in the text, if known.
// variant "card" — the screen after sign-up; "inline" — inside the sign-in form.
export default function VerifyEmailNotice({ login, email, variant = 'inline' }) {
  const [status, setStatus] = useState(null); // { ok, text }
  const [sending, setSending] = useState(false);

  async function handleResend() {
    setSending(true);
    setStatus(null);
    try {
      const data = await resendVerification(login);
      setStatus(data.emailSent
        ? { ok: true, text: 'Sent again. The old link no longer works.' }
        : { ok: false, text: 'Could not send the letter, try later.' });
    } catch (err) {
      let text = err.message;
      if (err.status === 429) text = 'We just sent one. Try again in a minute.';
      if (err.status === 409) text = 'This email is already confirmed. You can sign in.';
      setStatus({ ok: err.status === 409, text });
    } finally {
      setSending(false);
    }
  }

  const resend = (
    <button className="button button--secondary verify__resend" type="button" onClick={handleResend} disabled={sending}>
      {sending ? 'Sending…' : 'Send the letter again'}
    </button>
  );
  const statusLine = status && (
    <p className={`verify__status ${status.ok ? 'is-ok' : ''}`} role="status">{status.text}</p>
  );

  if (variant === 'card') {
    return (
      <div className="verify">
        <div className="verify__card">
          <div className="verify__glow" aria-hidden="true" />
          <span className="verify__fold" aria-hidden="true" />
          <span className="verify__caps">Sent to</span>
          <p className="verify__email">{email || 'your email'}</p>
          <p className="verify__text">
            Open the link in the letter, then sign in. It works for 24 hours.
          </p>
          <Enso className="verify__enso" />
        </div>
        {resend}
        {statusLine}
        <Link to="/login" className="auth-form__link verify__back">Back to sign in →</Link>
      </div>
    );
  }

  return (
    <div className="auth-notice auth-notice--warn">
      <p className="auth-notice__text">
        Your email is not confirmed yet. Open the link from the letter
        {email ? ` we sent to ${email}` : ''}
        , or get a new one.
      </p>
      {resend}
      {statusLine}
    </div>
  );
}

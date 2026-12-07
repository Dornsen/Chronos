import { useState } from "react";

import { resendVerification } from "../api/auth";

// Minimal "confirm your email" block with a resend button.
// login: login or email of the account; email: shown in the text, if known.
export default function VerifyEmailNotice({ login, email }) {
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);

  async function handleResend() {
    setSending(true);
    setStatus("");
    try {
      const data = await resendVerification(login);
      setStatus(data.emailSent ? "Letter sent again." : "Could not send the letter, try later.");
    } catch (err) {
      setStatus(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div role="status">
      <p className="auth-form__hint">
        We sent a confirmation link to {email || "your email"}. Open it, then sign in.
      </p>
      <button className="button" type="button" onClick={handleResend} disabled={sending}>
        {sending ? "Sending…" : "Send the letter again"}
      </button>
      {status && <p className="auth-form__hint">{status}</p>}
    </div>
  );
}

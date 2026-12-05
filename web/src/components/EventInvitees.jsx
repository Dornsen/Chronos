import { useId, useState } from "react";

import "../styles/event-invitees.css";
import { EMAIL_REGEX, INVITE_STATUS_LABELS } from "../utils/constants";

export default function EventInvitees({
  invitees,
  onAdd,
  onRevoke,
  error = "",
  disabled = false,
}) {
  const uid = useId();
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyEmail, setBusyEmail] = useState(null); 

  async function add() {
    const value = email.trim();
    setNotice("");

    if (!EMAIL_REGEX.test(value)) {
      setFieldError("Enter a valid email");
      return;
    }

    setFieldError("");
    setBusyEmail("");

    try {
      const result = await onAdd(value);
      setEmail("");
      if (result?.emailSent === false) {
        setNotice("Invited, but the email could not be sent.");
      }
    } catch (err) {
      setFieldError(err.details?.email || err.message);
    } finally {
      setBusyEmail(null);
    }
  }

  async function revoke(value) {
    setNotice("");
    setBusyEmail(value);

    try {
      await onRevoke(value);
    } finally {
      setBusyEmail(null);
    }
  }

  function handleKeyDown(e) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    add();
  }

  const busy = busyEmail !== null;

  return (
    <section className="invitees" aria-labelledby={`${uid}-title`}>
      <h3 className="invitees__title" id={`${uid}-title`}>
        Invite people
      </h3>
      <p className="invitees__hint">
        They get an email. Someone without an account can register with the
        same email and will see the event.
      </p>

      <div className="invitees__add">
        <label className="sr-only" htmlFor={`${uid}-email`}>
          Invite by email
        </label>
        <input
          className="field__input invitees__email"
          id={`${uid}-email`}
          type="email"
          placeholder="friend@example.com"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled || busy}
        />
        <button
          className="button invitees__button"
          type="button"
          onClick={add}
          disabled={disabled || busy}
        >
          {busyEmail === "" ? "Adding…" : "Add"}
        </button>
      </div>

      {fieldError && (
        <span className="field__error invitees__error">{fieldError}</span>
      )}
      {notice && (
        <p className="invitees__notice" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="invitees__error" role="alert">
          {error}
        </p>
      )}

      {invitees.length > 0 ? (
        <ul className="invitees__list">
          {invitees.map((invitee) => (
            <li
              className="invitee"
              key={invitee.email}
              data-status={invitee.status}
            >
              <span className="invitee__email">{invitee.email}</span>
              <span className="invitee__status">
                {INVITE_STATUS_LABELS[invitee.status] ?? invitee.status}
              </span>
              <button
                className="invitee__revoke"
                type="button"
                onClick={() => revoke(invitee.email)}
                disabled={disabled || busy}
                aria-label={`${
                  invitee.status === "draft" ? "Remove" : "Revoke invitation for"
                } ${invitee.email}`}
              >
                {invitee.status === "draft" ? "Remove" : "Revoke"}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="invitees__empty">No one invited yet.</p>
      )}
    </section>
  );
}
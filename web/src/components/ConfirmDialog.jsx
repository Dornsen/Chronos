import { useEffect, useRef, useState } from 'react';

import '../styles/confirm.css';

// Confirmation in the app style instead of window.confirm.
// await confirmDialog({ title, text, confirmLabel }) → true / false.
let show = null;

export function confirmDialog(options) {
  // ConfirmHost is mounted in App; without it the action is not confirmed
  if (!show) return Promise.resolve(false);
  return new Promise((resolve) => {
    show({ ...options, resolve });
  });
}

export default function ConfirmHost() {
  const [req, setReq] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    show = setReq;
    return () => { show = null; };
  }, []);

  useEffect(() => {
    if (req && ref.current && !ref.current.open) ref.current.showModal();
  }, [req]);

  function finish(answer) {
    ref.current?.close();
    req?.resolve(answer);
    setReq(null);
  }

  if (!req) return null;

  // a click outside the card is for the mouse; from the keyboard Esc closes it (onCancel)
  return (
    <dialog
      ref={ref}
      className="confirm"
      aria-modal="true"
      aria-labelledby="confirm-title"
      aria-describedby={req.text ? 'confirm-text' : undefined}
      onCancel={(e) => { e.preventDefault(); finish(false); }}
      onClick={(e) => { if (e.target === e.currentTarget) finish(false); }}
    >
      <div className="confirm__box">
        <h2 className="confirm__title" id="confirm-title">{req.title}</h2>
        {req.text && <p className="confirm__text" id="confirm-text">{req.text}</p>}
        <div className="confirm__actions">
          {/* focus on "cancel": Enter never deletes anything by accident */}
          <button type="button" className="button button--secondary" autoFocus onClick={() => finish(false)}>
            cancel
          </button>
          <button type="button" className={`button ${req.danger === false ? '' : 'confirm__danger'}`} onClick={() => finish(true)}>
            {req.confirmLabel || 'delete'}
          </button>
        </div>
      </div>
    </dialog>
  );
}

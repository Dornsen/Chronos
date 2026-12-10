import { useEffect, useRef, useState } from 'react';

import '../styles/confirm.css';

// Підтвердження у стилі застосунку замість window.confirm.
// await confirmDialog({ title, text, confirmLabel }) → true / false.
let show = null;

export function confirmDialog(options) {
  // ConfirmHost змонтований в App; без нього дію не підтверджуємо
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

  // клік поза карткою — для миші; з клавіатури закриває Esc (onCancel)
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
          {/* фокус на «скасувати»: Enter нічого не видаляє випадково */}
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

import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDismiss } from '../hooks/useDismiss';

const GAP = 8;
const MARGIN = 12;

// Placed right of `anchor` (DOMRect) if it fits, else left; centered without one.
// Closes on Escape / outside click and restores focus.
export default function Popover({
  anchor, onClose, label, className = '', children,
}) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  const returnFocus = useRef(document.activeElement);

  useDismiss(ref, onClose);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left;
    let top;
    if (!anchor) {
      left = (vw - width) / 2;
      top = Math.max(MARGIN, (vh - height) / 3);
    } else {
      left = anchor.right + GAP;
      if (left + width > vw - MARGIN) left = anchor.left - GAP - width;
      if (left < MARGIN) left = Math.min(vw - width - MARGIN, Math.max(MARGIN, anchor.left));
      top = anchor.top;
      if (top + height > vh - MARGIN) top = vh - MARGIN - height;
    }
    setPos({ left: Math.max(MARGIN, left), top: Math.max(MARGIN, top) });
  }, [anchor]);

  useLayoutEffect(() => {
    const el = ref.current;
    const first = el?.querySelector('[data-autofocus]') || el?.querySelector('input, button, select, textarea, [href]');
    first?.focus();
    const back = returnFocus.current;
    return () => {
      if (back && document.contains(back)) back.focus();
    };
  }, []);

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      className={`popover ${className}`}
      style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }}
    >
      {children}
    </div>,
    document.body,
  );
}

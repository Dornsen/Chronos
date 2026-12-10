import { useEffect, useRef } from 'react';

function isTyping(target) {
  if (!target) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return true;
  // ignore keys inside modal dialogs
  return Boolean(target.closest?.('[aria-modal="true"]'));
}

// Single-key shortcuts; skipped while typing or with Ctrl / Cmd / Alt. map: { key: handler }.
export function useHotkeys(map, enabled = true) {
  const mapRef = useRef(map);
  mapRef.current = map;

  useEffect(() => {
    if (!enabled) return undefined;
    function onKey(e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      const handler = mapRef.current[e.key] || mapRef.current[e.key.toLowerCase()];
      if (handler) {
        e.preventDefault();
        handler(e);
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [enabled]);
}

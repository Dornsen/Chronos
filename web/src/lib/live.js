// One SSE connection per tab (GET /api/live). After any change to calendars
// or events the API sends "changed", and subscribed hooks reload their data.
const API_URL = import.meta.env.VITE_API_URL;
const DEBOUNCE_MS = 300;

const listeners = new Set();
let source = null;
let sourceToken = null;
let timer = null;
let wasOpen = false;

function notify() {
  // several changes in a row (e.g. event + invitation) → one reload
  clearTimeout(timer);
  timer = setTimeout(() => listeners.forEach((fn) => fn()), DEBOUNCE_MS);
}

function open(token) {
  if (source && sourceToken === token) return;
  close();
  if (!token || typeof EventSource === 'undefined') return;
  sourceToken = token;
  wasOpen = false;
  source = new EventSource(`${API_URL}/api/live?token=${encodeURIComponent(token)}`);
  source.addEventListener('changed', notify);
  // after a break EventSource reconnects by itself; missed changes are loaded at once
  source.addEventListener('open', () => {
    if (wasOpen) notify();
    wasOpen = true;
  });
}

function close() {
  source?.close();
  source = null;
  sourceToken = null;
}

export function subscribeLive(token, fn) {
  listeners.add(fn);
  open(token);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) close();
  };
}

// Одне SSE-з'єднання на вкладку (GET /api/live). Після будь-якої зміни календарів
// чи подій API шле "changed", і підписані хуки перезавантажують свої дані.
const API_URL = import.meta.env.VITE_API_URL;
const DEBOUNCE_MS = 300;

const listeners = new Set();
let source = null;
let sourceToken = null;
let timer = null;
let wasOpen = false;

function notify() {
  // кілька змін поспіль (напр. подія + запрошення) → одне перезавантаження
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
  // після обриву EventSource сам перепідключається; пропущені зміни підтягуємо одразу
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

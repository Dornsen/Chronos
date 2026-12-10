// Live updates over Server-Sent Events: GET /api/live keeps a connection open,
// and after any change to calendars or events every open tab gets a short
// "changed" message and reloads what it shows. The message carries no data,
// so nobody learns anything they could not already fetch.

const HEARTBEAT_MS = 25_000;

const clients = new Set();
let heartbeat = null;

function write(res, text) {
  try {
    res.write(text);
  } catch {
    clients.delete(res);
  }
}

// Proxies close idle connections: a comment line every 25 s keeps it open.
function startHeartbeat() {
  if (heartbeat) return;
  heartbeat = setInterval(() => {
    clients.forEach((res) => write(res, ': ping\n\n'));
  }, HEARTBEAT_MS);
  heartbeat.unref();
}

function stopHeartbeatIfIdle() {
  if (clients.size || !heartbeat) return;
  clearInterval(heartbeat);
  heartbeat = null;
}

export function addClient(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    // nginx and similar proxies must not buffer the stream.
    'X-Accel-Buffering': 'no',
  });
  // Reconnect after 3 s if the connection drops.
  write(res, 'retry: 3000\n\n');
  clients.add(res);
  startHeartbeat();

  req.on('close', () => {
    clients.delete(res);
    stopHeartbeatIfIdle();
  });
}

// scope: "events" | "calendars".
export function broadcast(scope) {
  const message = `event: changed\ndata: ${JSON.stringify({ scope })}\n\n`;
  clients.forEach((res) => write(res, message));
}

// On shutdown: end the open streams, otherwise server.close() waits for them.
export function closeAll() {
  clients.forEach((res) => res.end());
  clients.clear();
  stopHeartbeatIfIdle();
}

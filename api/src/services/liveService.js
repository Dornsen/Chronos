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
    'X-Accel-Buffering': 'no',
  });
  write(res, 'retry: 3000\n\n');
  clients.add(res);
  startHeartbeat();

  req.on('close', () => {
    clients.delete(res);
    stopHeartbeatIfIdle();
  });
}

export function broadcast(scope) {
  const message = `event: changed\ndata: ${JSON.stringify({ scope })}\n\n`;
  clients.forEach((res) => write(res, message));
}

export function closeAll() {
  clients.forEach((res) => res.end());
  clients.clear();
  stopHeartbeatIfIdle();
}

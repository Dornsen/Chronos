import mongoose from 'mongoose';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { markExistingUsersVerified } from './services/authService.js';
import { startReminderWorker, stopReminderWorker } from './services/reminderService.js';
import { closeAll as closeLiveStreams } from './services/liveService.js';

// How long open requests may take to finish on shutdown before the process quits anyway.
const SHUTDOWN_TIMEOUT_MS = 10_000;

let server = null;
let shuttingDown = false;

/**
 * docker compose stop / Ctrl+C: stop taking new requests, let the open ones finish,
 * stop the reminder worker, close the database, then exit.
 */
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, shutting down`);

  setTimeout(() => {
    console.error('Shutdown took too long, exiting');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();

  closeLiveStreams();
  const httpClosed = server
    ? new Promise((resolve) => { server.close(resolve); })
    : Promise.resolve();
  await Promise.all([httpClosed, stopReminderWorker()]);
  await mongoose.disconnect();
  process.exit(0);
}

async function start() {
  await mongoose.connect(env.mongoUri);
  console.log('MongoDB connected');
  await markExistingUsersVerified();

  server = createApp().listen(env.port, () => {
    console.log(`API listening on :${env.port}`);
  });

  // Email reminders: checked once a minute (tests call sendDueReminders directly).
  startReminderWorker();
}

['SIGTERM', 'SIGINT'].forEach((signal) => process.on(signal, () => shutdown(signal)));

// A forgotten await somewhere: log it, keep serving.
process.on('unhandledRejection', (err) => console.error('Unhandled rejection', err));
// A real bug left the process in an unknown state: log and exit;
// Docker (restart: unless-stopped) starts a clean one.
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception', err);
  process.exit(1);
});

start().catch((err) => {
  console.error('Failed to start', err);
  process.exit(1);
});

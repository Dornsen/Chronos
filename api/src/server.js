import mongoose from 'mongoose';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { markExistingUsersVerified } from './services/authService.js';
import { startReminderWorker } from './services/reminderService.js';

async function start() {
  await mongoose.connect(env.mongoUri);
  console.log('MongoDB connected');
  await markExistingUsersVerified();

  createApp().listen(env.port, () => {
    console.log(`API listening on :${env.port}`);
  });

  // Email reminders: checked once a minute (tests call sendDueReminders directly).
  startReminderWorker();
}

start().catch((err) => {
  console.error('Failed to start', err);
  process.exit(1);
});

process.on('unhandledRejection', (err) => console.error('Unhandled rejection', err));

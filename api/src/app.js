import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { notFoundHandler, errorHandler } from './middleware/errors.js';
import authRoutes from './routes/auth.js';
import calendarRoutes from './routes/calendars.js';
import eventRoutes from './routes/events.js';
import moodRoutes from './routes/mood.js';
import noteRoutes from './routes/notes.js';
import userRoutes from './routes/users.js';
import liveRoutes from './routes/live.js';
import { broadcast } from './services/liveService.js';

const PING_TIMEOUT_MS = 2000;

async function pingDatabase() {
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected) return false;
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(false), PING_TIMEOUT_MS);
  });
  const ping = mongoose.connection.db.admin().ping().then(() => true, () => false);
  const result = await Promise.race([ping, timeout]);
  clearTimeout(timer);
  return result;
}

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.clientOrigin }));
  app.use(express.json({ limit: '100kb' }));
  if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

  app.get('/api/health', async (req, res) => {
    const dbUp = await pingDatabase();
    res.status(dbUp ? 200 : 503).json({ status: dbUp ? 'ok' : 'error', db: dbUp ? 'up' : 'down' });
  });

  app.use(['/api/calendars', '/api/events'], (req, res, next) => {
    if (req.method !== 'GET') {
      const scope = req.baseUrl.endsWith('events') ? 'events' : 'calendars';
      res.on('finish', () => {
        if (res.statusCode < 400) broadcast(scope);
      });
    }
    next();
  });

  app.use('/api/live', liveRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/calendars', calendarRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/mood', moodRoutes);
  app.use('/api/notes', noteRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

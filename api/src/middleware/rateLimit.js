import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { tooManyRequests } from '../utils/errors.js';

export const authLimiter = rateLimit({
  windowMs: 60_000,
  limit: () => env.authRateLimit,
  skip: () => env.authRateLimit === 0,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler(req, res, next) {
    next(tooManyRequests('Too many attempts, try again in a minute'));
  },
});

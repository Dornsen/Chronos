import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { tooManyRequests } from '../utils/errors.js';

/*
 * Brute-force protection for sign-in, sign-up and "resend the letter":
 * at most env.authRateLimit requests a minute from one IP (AUTH_RATE_LIMIT, 0 = off).
 * Counted in memory: enough for one API instance.
 * The answer goes through the common error handler: 429 { error }.
 */
export const authLimiter = rateLimit({
  windowMs: 60_000,
  limit: () => env.authRateLimit,
  skip: () => env.authRateLimit === 0,
  standardHeaders: 'draft-7', // RateLimit-* headers tell the client when to retry
  legacyHeaders: false,
  handler(req, res, next) {
    next(tooManyRequests('Too many attempts, try again in a minute'));
  },
});

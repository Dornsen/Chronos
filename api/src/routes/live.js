import { Router } from 'express';
import { User } from '../models/User.js';
import { unauthorized } from '../utils/errors.js';
import { verifyToken } from '../services/authService.js';
import { addClient } from '../services/liveService.js';

const router = Router();

// EventSource in the browser cannot send headers, so the token comes as ?token=.
router.get('/', async (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  if (!token) throw unauthorized();

  const { sub, iat } = verifyToken(token);
  const user = await User.findById(sub).select('+passwordChangedAt');
  if (!user) throw unauthorized('User no longer exists');
  if (user.passwordChangedAt && iat * 1000 < user.passwordChangedAt.getTime()) {
    throw unauthorized('Session expired, sign in again');
  }

  addClient(req, res);
});

export default router;

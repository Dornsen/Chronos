import { User } from '../models/User.js';
import { unauthorized } from '../utils/errors.js';
import { verifyToken } from '../services/authService.js';

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) throw unauthorized();

  const { sub, iat } = verifyToken(token);
  const user = await User.findById(sub).select('+passwordChangedAt');
  if (!user) throw unauthorized('User no longer exists');
  // The password was changed after this token was issued.
  if (user.passwordChangedAt && iat * 1000 < user.passwordChangedAt.getTime()) {
    throw unauthorized('Session expired, sign in again');
  }

  req.user = user;
  next();
}

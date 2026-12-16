import { env } from '../config/env.js';
import * as authService from '../services/authService.js';

export async function register(req, res) {
  res.status(201).json(await authService.register(req.body ?? {}));
}

export async function verifyEmail(req, res) {
  const result = await authService.verifyEmail(req.query.token);
  const query = result === 'verified' ? 'verified=1' : `verified=0&reason=${result}`;
  res.redirect(302, `${env.clientOrigin}/login?${query}`);
}

export async function resendVerification(req, res) {
  res.json(await authService.resendVerification(req.body ?? {}));
}

export async function login(req, res) {
  const { user, token } = await authService.login(req.body ?? {});
  res.json({ user, token });
}

export function me(req, res) {
  res.json({ user: req.user });
}

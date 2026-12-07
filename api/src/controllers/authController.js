import { env } from '../config/env.js';
import * as authService from '../services/authService.js';

// { user, verificationRequired: true, emailSent } or, without confirmation, { user, token, ... }.
export async function register(req, res) {
  res.status(201).json(await authService.register(req.body ?? {}));
}

/**
 * The link from the confirmation letter is opened in a browser, so the answer is
 * a redirect to the login page of the frontend, not JSON:
 * /login?verified=1, or /login?verified=0&reason=expired|invalid.
 */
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

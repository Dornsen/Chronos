import * as authService from '../services/authService.js';
import * as userService from '../services/userService.js';

export async function changePassword(req, res) {
  res.json(await authService.changePassword(req.user, req.body));
}

export async function deleteAccount(req, res) {
  await userService.deleteAccount(req.user, req.body);
  res.status(204).end();
}

export async function updateSettings(req, res) {
  const user = await userService.updateSettings(req.user, req.body);
  res.json({ user });
}

export async function updateMe(req, res) {
  const user = await userService.updateMe(req.user, req.body);
  res.json({ user });
}

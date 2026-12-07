import * as userService from '../services/userService.js';

export async function updateSettings(req, res) {
  const user = await userService.updateSettings(req.user, req.body);
  res.json({ user });
}

export async function updateMe(req, res) {
  const user = await userService.updateMe(req.user, req.body);
  res.json({ user });
}

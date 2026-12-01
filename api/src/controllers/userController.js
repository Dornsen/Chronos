import * as userService from '../services/userService.js';

export async function updateMe(req, res) {
  const user = await userService.updateMe(req.user, req.body);
  res.json({ user });
}

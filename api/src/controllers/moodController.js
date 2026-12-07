import * as moodService from '../services/moodService.js';

// Every mood route except export and "delete history" needs the tracker turned on.
export function requireMoodEnabled(req, res, next) {
  moodService.assertMoodEnabled(req.user);
  next();
}

export async function list(req, res) {
  res.json({ entries: await moodService.listEntries(req.user, req.query) });
}

export async function save(req, res) {
  res.json({ entry: await moodService.saveEntry(req.user, req.params.date, req.body) });
}

export async function remove(req, res) {
  await moodService.deleteEntry(req.user, req.params.date);
  res.status(204).end();
}

export async function removeAll(req, res) {
  await moodService.deleteAllEntries(req.user);
  res.status(204).end();
}

export async function stats(req, res) {
  res.json(await moodService.getStats(req.user, req.query));
}

// Downloaded as a file: chronos-mood-2026-12-07.json
export async function exportData(req, res) {
  const data = await moodService.exportData(req.user);
  res.attachment(`chronos-mood-${moodService.todayOf(req.user)}.json`);
  res.json(data);
}

import * as noteService from '../services/noteService.js';

export async function list(req, res) {
  res.json(await noteService.listNotes(req.user, req.query));
}

export async function create(req, res) {
  res.status(201).json({ note: await noteService.createNote(req.user, req.body) });
}

export async function update(req, res) {
  res.json({ note: await noteService.updateNote(req.params.id, req.user, req.body) });
}

export async function remove(req, res) {
  await noteService.deleteNote(req.params.id, req.user);
  res.status(204).end();
}

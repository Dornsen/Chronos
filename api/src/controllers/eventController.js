import * as eventService from '../services/eventService.js';

export async function list(req, res) {
  const events = await eventService.listEvents(req.user._id, req.query);
  res.json({ events });
}

export async function search(req, res) {
  const events = await eventService.searchEvents(req.user._id, req.query);
  res.json({ events });
}

export async function create(req, res) {
  const event = await eventService.createEvent(req.user._id, req.body);
  res.status(201).json({ event });
}

export async function getOne(req, res) {
  const event = await eventService.getEvent(req.params.id, req.user._id);
  res.json({ event });
}

export async function update(req, res) {
  const event = await eventService.updateEvent(req.params.id, req.user._id, req.body);
  res.json({ event });
}

export async function remove(req, res) {
  await eventService.deleteEvent(req.params.id, req.user._id);
  res.status(204).end();
}

// --- invitations ---

export async function invite(req, res) {
  const { event, emailSent } = await eventService.inviteToEvent(req.params.id, req.user, req.body);
  res.status(201).json({ event, emailSent });
}

export async function removeInvitee(req, res) {
  const event = await eventService.removeInvitee(req.params.id, req.user._id, req.params.email);
  res.json({ event });
}

export async function answerInvitation(req, res) {
  const event = await eventService.answerInvitation(req.params.id, req.user._id, req.body);
  res.json({ event });
}

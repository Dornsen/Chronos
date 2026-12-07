import * as calendarService from '../services/calendarService.js';
import * as memberService from '../services/memberService.js';

export async function list(req, res) {
  const calendars = await calendarService.listCalendars(req.user._id);
  res.json({ calendars });
}

export async function create(req, res) {
  const calendar = await calendarService.createCalendar(req.user._id, req.body);
  res.status(201).json({ calendar });
}

export async function getOne(req, res) {
  const calendar = await calendarService.getCalendar(req.params.id, req.user._id);
  res.json({ calendar });
}

export async function update(req, res) {
  const calendar = await calendarService.updateCalendar(req.params.id, req.user._id, req.body);
  res.json({ calendar });
}

export async function updateMySettings(req, res) {
  const calendar = await calendarService.updateMySettings(req.params.id, req.user._id, req.body);
  res.json({ calendar });
}

export async function remove(req, res) {
  await calendarService.deleteCalendar(req.params.id, req.user._id);
  res.status(204).end();
}

// --- members ---

export async function addMember(req, res) {
  const { calendar, emailSent } = await memberService.addMember(req.params.id, req.user, req.body);
  res.status(201).json({ calendar, emailSent });
}

export async function changeMemberRole(req, res) {
  const { id, userId } = req.params;
  const calendar = await memberService.changeMemberRole(id, req.user._id, userId, req.body);
  res.json({ calendar });
}

export async function removeMember(req, res) {
  const calendar = await memberService.removeMember(req.params.id, req.user._id, req.params.userId);
  // Leaving: nothing to show, the calendar is no longer visible to this user.
  if (calendar === null) res.status(204).end();
  else res.json({ calendar });
}

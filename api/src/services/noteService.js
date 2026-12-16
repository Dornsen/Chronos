import { Calendar } from '../models/Calendar.js';
import { Note } from '../models/Note.js';
import { MAX_NOTE_LENGTH, NOTE_TARGETS } from '../config/constants.js';
import { badRequest, notFound } from '../utils/errors.js';
import { assertObjectId, pickFields } from '../utils/validate.js';
import { countDays, localDay, parseDay } from '../utils/dates.js';
import { INVITEE, getCalendarForUser, getEventForUser } from './access.js';

const MAX_RANGE_DAYS = 400;

export const timeZoneOf = (user) => user.timezone || 'UTC';

function parseText(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw badRequest('Validation failed', { text: 'Text is required' });
  }
  if (text.trim().length > MAX_NOTE_LENGTH) {
    throw badRequest('Validation failed', { text: `Text must be at most ${MAX_NOTE_LENGTH} characters` });
  }
  return text.trim();
}

export function eventDays(event, timeZone) {
  if (event.allDay) {
    const utcDay = (date) => date.toISOString().slice(0, 10);
    return { first: utcDay(event.start), last: utcDay(event.end) };
  }
  const lastMoment = event.end > event.start ? new Date(event.end.getTime() - 1) : event.end;
  return { first: localDay(event.start, timeZone), last: localDay(lastMoment, timeZone) };
}

export function parseDayRange(query, maxDays = MAX_RANGE_DAYS) {
  const details = {};
  if (!parseDay(query.from)) details.from = 'from must be a date like 2026-12-01';
  if (!parseDay(query.to)) details.to = 'to must be a date like 2026-12-31';
  if (Object.keys(details).length === 0) {
    if (query.to < query.from) details.to = 'to must not be before from';
    else if (countDays(query.from, query.to) > maxDays) {
      details.to = `The range must be at most ${maxDays} days`;
    }
  }
  if (Object.keys(details).length > 0) throw badRequest('Validation failed', details);
  return { from: query.from, to: query.to };
}

async function eventNotesInRange(user, from, to) {
  const notes = await Note.find({ author: user._id, target: 'event' })
    .populate('event', 'start end allDay');
  const timeZone = timeZoneOf(user);

  return notes
    .filter((n) => n.event)
    .map((n) => ({ note: n, days: eventDays(n.event, timeZone) }))
    .filter(({ days }) => days.first <= to && days.last >= from)
    .map(({ note, days }) => ({
      ...note.toJSON(),
      event: note.event._id,
      date: days.first < from ? from : days.first,
    }));
}

export async function listNotes(user, query) {
  const modes = ['from', 'event', 'calendar'].filter((k) => query[k] !== undefined);
  if (modes.length !== 1) {
    throw badRequest('Send either from & to, or event, or calendar');
  }

  if (query.event !== undefined) {
    const { role } = await getEventForUser(query.event, user._id);
    if (role === INVITEE) throw notFound('Event not found');
    const notes = await Note.find({ author: user._id, target: 'event', event: query.event })
      .sort({ createdAt: 1 });
    return { notes };
  }

  if (query.calendar !== undefined) {
    await getCalendarForUser(query.calendar, user._id);
    const notes = await Note.find({ author: user._id, target: 'calendar', calendar: query.calendar })
      .sort({ createdAt: 1 });
    return { notes };
  }

  const { from, to } = parseDayRange(query);
  const dayNotes = await Note.find({
    author: user._id, target: 'day', date: { $gte: from, $lte: to },
  });
  const notes = [...dayNotes.map((n) => n.toJSON()), ...await eventNotesInRange(user, from, to)]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

  if (query.fields === 'date') return { dates: [...new Set(notes.map((n) => n.date))] };
  return { notes };
}

export async function createNote(user, body) {
  const fields = pickFields(body, ['target', 'date', 'event', 'calendar', 'text']);
  if (!NOTE_TARGETS.includes(fields.target)) {
    throw badRequest('Validation failed', { target: `target must be one of: ${NOTE_TARGETS.join(', ')}` });
  }
  const text = parseText(fields.text);
  const note = { author: user._id, target: fields.target, text };

  if (fields.target === 'day') {
    if (!parseDay(fields.date)) throw badRequest('Validation failed', { date: 'date must be a date like 2026-12-05' });
    note.date = fields.date;
  } else if (fields.target === 'event') {
    if (fields.event === undefined) throw badRequest('Validation failed', { event: 'event is required' });
    const { event, role } = await getEventForUser(fields.event, user._id);
    if (role === INVITEE) throw notFound('Event not found');
    note.event = event._id;
    note.calendar = event.calendar;
  } else {
    if (fields.calendar === undefined) throw badRequest('Validation failed', { calendar: 'calendar is required' });
    const { calendar } = await getCalendarForUser(fields.calendar, user._id);
    note.calendar = calendar._id;
  }

  return Note.create(note);
}

async function findOwnNote(noteId, userId) {
  assertObjectId(noteId, 'note');
  const note = await Note.findOne({ _id: noteId, author: userId });
  if (!note) throw notFound('Note not found');
  return note;
}

export async function updateNote(noteId, user, body) {
  const note = await findOwnNote(noteId, user._id);
  note.text = parseText(pickFields(body, ['text']).text);
  await note.save();
  return note;
}

export async function deleteNote(noteId, user) {
  const note = await findOwnNote(noteId, user._id);
  await note.deleteOne();
}

export function dayNotesBetween(userId, from = '0000-01-01', to = '9999-12-31') {
  return Note.find({
    author: userId, target: 'day', date: { $gte: from, $lte: to },
  }).sort({ date: 1, createdAt: 1 });
}

export const deleteEventNotes = (eventId) => Note.deleteMany({ event: eventId });

export const deleteCalendarNotes = (calendarId) => Note.deleteMany({ calendar: calendarId });

export const deleteMemberNotes = (calendarId, userId) => Note.deleteMany({
  calendar: calendarId, author: userId,
});

export const deleteCalendarEventNotes = (calendarId) => Note.deleteMany({
  calendar: calendarId, target: 'event',
});

export async function moveEventNotes(eventId, calendarId) {
  await Note.updateMany({ event: eventId }, { $set: { calendar: calendarId } });
  const calendar = await Calendar.findById(calendarId).select('members.user');
  const memberIds = calendar ? calendar.members.map((m) => m.user) : [];
  await Note.deleteMany({ event: eventId, author: { $nin: memberIds } });
}

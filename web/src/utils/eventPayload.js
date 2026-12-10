import { toReminderMinutes } from './constants';
import { toApiDateTime } from './dates';

// Form values -> body of POST /api/events
export function buildEventPayload(values) {
  const {
    calendar, category, name, description, allDay, start, end, location, color, reminder,
  } = values;

  const payload = {
    calendar,
    category,
    name: name.trim(),
    allDay,
    // all-day: "YYYY-MM-DD" as is; otherwise ISO with the time zone
    start: allDay ? start : toApiDateTime(start),
  };

  if (description.trim()) payload.description = description.trim();
  if (color) payload.color = color;
  const reminderMinutes = toReminderMinutes(reminder);
  if (reminderMinutes !== null) payload.reminderMinutes = reminderMinutes;

  if (category === 'arrangement') {
    if (end) payload.end = allDay ? end : toApiDateTime(end);
    if (location.trim()) payload.location = location.trim();
  }

  return payload;
}

export function buildSearchParams({ q, categories, calendars }) {
  return {
    q: q.trim(),
    categories: categories.join(','),
    calendars: calendars.join(','),
  };
}

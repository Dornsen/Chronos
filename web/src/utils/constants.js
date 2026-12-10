export const EVENT_CATEGORIES = ['arrangement', 'reminder', 'task'];

export const EVENT_CATEGORY_LABELS = {
  arrangement: 'Arrangement',
  reminder: 'Reminder',
  task: 'Task',
};

export const ACCESS_LABELS = {
  owner: 'Owner',
  editor: 'Can edit',
  viewer: 'Can view',
};

export const CALENDAR_COLOR_OPTIONS = [
  { value: '#f5c6ec', label: 'Pink' },
  { value: '#b8a4f4', label: 'Purple' },
  { value: '#f7bb9a', label: 'Peach' },
  { value: '#a8edd0', label: 'Mint' },
  { value: '#f26b7a', label: 'Red' },
];

// Email reminder before the start (API: reminderMinutes, null = none).
// Select values are strings; '' = no reminder.
export const REMINDER_OPTIONS = [
  { value: '', label: 'No reminder' },
  { value: '0', label: 'At start time' },
  { value: '5', label: '5 minutes before' },
  { value: '10', label: '10 minutes before' },
  { value: '15', label: '15 minutes before' },
  { value: '30', label: '30 minutes before' },
  { value: '60', label: '1 hour before' },
  { value: '120', label: '2 hours before' },
  { value: '1440', label: '1 day before' },
];

export function toReminderMinutes(value) {
  return value === '' || value === null || value === undefined ? null : Number(value);
}

export function reminderLabel(minutes) {
  const option = REMINDER_OPTIONS.find((o) => o.value === String(minutes));
  return option ? option.label.toLowerCase() : `${minutes} minutes before`;
}

export function fromReminderMinutes(minutes) {
  return minutes === null || minutes === undefined ? '' : String(minutes);
}

export const DEFAULT_REGION = 'UA';
export const DEFAULT_CALENDAR_COLOR = '#b8a4f4';

export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const INVITE_STATUS_LABELS = {
  draft: 'Will be invited',
  pending: 'Pending',
  accepted: 'Accepted',
  declined: 'Declined',
};

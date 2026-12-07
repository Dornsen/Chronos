export const EVENT_CATEGORIES = Object.freeze(['arrangement', 'reminder', 'task']);

export const MEMBER_ROLES = Object.freeze(['owner', 'editor', 'viewer']);

export const INVITE_STATUSES = Object.freeze(['pending', 'accepted', 'declined']);

// Default length of an arrangement when the client sends no `end`.
export const DEFAULT_ARRANGEMENT_MINUTES = 60;

export const DEFAULT_REGION = 'UA';
export const DEFAULT_CALENDAR_COLOR = '#3b82f6';

export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Checked after lowercasing, so "Hernan_Cortes" is stored as "hernan_cortes".
// Never contains "@", so a login can always be told apart from an email.
export const LOGIN_REGEX = /^[a-z0-9_]{3,30}$/;

// Email reminder before an event starts, in minutes (0 = at the start time).
// The form offers these values; anything else is rejected.
export const REMINDER_MINUTES = Object.freeze([0, 5, 10, 15, 30, 60, 120, 1440]);

// Mood tracker (see the Mood + notes concept).
export const MOOD_MIN_LEVEL = 1;
export const MOOD_MAX_LEVEL = 5;
export const DEFAULT_FEELINGS = Object.freeze([
  'calm', 'focused', 'tired', 'anxious', 'proud', 'grateful', 'social',
]);
export const MAX_FEELINGS_PER_ENTRY = 10;
export const MAX_FEELINGS_IN_LIST = 20;
export const MAX_FEELING_LENGTH = 20;
export const NOTE_TARGETS = Object.freeze(['day', 'event', 'calendar']);
export const MAX_NOTE_LENGTH = 2000;
export const TIME_OF_DAY_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/; // "21:00"

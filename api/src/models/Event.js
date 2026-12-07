import mongoose from 'mongoose';
import {
  DEFAULT_ARRANGEMENT_MINUTES,
  EMAIL_REGEX,
  EVENT_CATEGORIES,
  HEX_COLOR_REGEX,
  INVITE_STATUSES,
  REMINDER_MINUTES,
} from '../config/constants.js';

const inviteeSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: [EMAIL_REGEX, 'Invitee email is invalid'],
    },
    // Filled when the invited email belongs to a registered user.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    status: { type: String, enum: INVITE_STATUSES, default: 'pending' },
  },
  { _id: false },
);

const eventSchema = new mongoose.Schema(
  {
    calendar: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Calendar',
      required: [true, 'Calendar is required'],
    },
    creator: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    category: {
      type: String,
      enum: { values: EVENT_CATEGORIES, message: 'Category must be arrangement, reminder or task' },
      required: [true, 'Category is required'],
    },
    name: {
      type: String,
      required: [true, 'Event name is required'],
      trim: true,
      maxlength: [150, 'Event name must be at most 150 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, 'Description must be at most 2000 characters'],
      default: '',
    },
    // Required for every category: arrangement start, reminder time, task deadline/day.
    start: { type: Date, required: [true, 'Start date is required'] },
    // Always set before save: see the pre-validate hook below.
    end: { type: Date },
    allDay: { type: Boolean, default: false },
    // arrangement only
    location: { type: String, trim: true, maxlength: 200 },
    // task only
    done: { type: Boolean, default: false },
    // Color of this one event; wins over the member's eventColor and the calendar color.
    // null = no own color.
    color: {
      type: String,
      default: null,
      match: [HEX_COLOR_REGEX, 'Color must be a hex value like #3b82f6'],
    },
    invitees: { type: [inviteeSchema], default: [] },
    // Email reminder N minutes before start (see REMINDER_MINUTES); null = no reminder.
    reminderMinutes: {
      type: Number,
      default: null,
      enum: { values: [...REMINDER_MINUTES, null], message: 'Unsupported reminder time' },
    },
    // Internal, not in the API response. remindAt = start - reminderMinutes,
    // reminderSent = the letters went out. Both are recomputed by the hook below.
    remindAt: { type: Date, default: null },
    reminderSent: { type: Boolean, default: false },
    // Set only on events generated from the holidays API ("UA:2026-04-12:Easter Sunday").
    // Never accepted from clients. Not part of the API response.
    holidayKey: { type: String },
  },
  { timestamps: true },
);

// Calendar grid queries: events of calendar(s) in a date range.
// (The search bar matches substrings with a regex, so there is no text index.)
eventSchema.index({ calendar: 1, start: 1, end: 1 });

// "Events I'm invited to" (lists) and "invitations sent to this email" (linking on sign-up).
eventSchema.index({ 'invitees.user': 1 });
eventSchema.index({ 'invitees.email': 1 });

// A holiday appears in a calendar once, even if two requests sync it at the same time.
// Partial: ordinary events have no holidayKey and are not in this index at all.
eventSchema.index(
  { calendar: 1, holidayKey: 1 },
  { unique: true, partialFilterExpression: { holidayKey: { $type: 'string' } } },
);

// The reminder worker looks only at reminders that are not sent yet, by time.
eventSchema.index(
  { remindAt: 1 },
  { partialFilterExpression: { reminderSent: false, remindAt: { $type: 'date' } } },
);

// Safety net for events created without the service (e.g. seeds, tests).
// The service computes start/end itself: see eventService.resolveDates().
eventSchema.pre('validate', function normalizeEnd() {
  if (!this.start) return;

  if (!this.end) {
    this.end = this.category === 'arrangement'
      ? new Date(this.start.getTime() + DEFAULT_ARRANGEMENT_MINUTES * 60_000)
      : this.start;
  }

  if (this.end < this.start) {
    this.invalidate('end', 'End date cannot be before start date');
  }

  if (this.category !== 'arrangement') this.location = undefined;
  if (this.category !== 'task') this.done = undefined;

  // New event, moved event or a new reminder time: schedule the reminder again,
  // so a moved event reminds once more at its new time.
  if (this.isNew || this.isModified('start') || this.isModified('reminderMinutes')) {
    this.remindAt = this.reminderMinutes === null || this.reminderMinutes === undefined
      ? null
      : new Date(this.start.getTime() - this.reminderMinutes * 60_000);
    this.reminderSent = false;
  }
});

eventSchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.__v;
    delete ret.holidayKey;
    delete ret.remindAt;
    delete ret.reminderSent;
    return ret;
  },
});

export const Event = mongoose.model('Event', eventSchema);

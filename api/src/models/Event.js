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
    start: { type: Date, required: [true, 'Start date is required'] },
    end: { type: Date },
    allDay: { type: Boolean, default: false },
    location: { type: String, trim: true, maxlength: 200 },
    done: { type: Boolean, default: false },
    color: {
      type: String,
      default: null,
      match: [HEX_COLOR_REGEX, 'Color must be a hex value like #3b82f6'],
    },
    invitees: { type: [inviteeSchema], default: [] },
    reminderMinutes: {
      type: Number,
      default: null,
      enum: { values: [...REMINDER_MINUTES, null], message: 'Unsupported reminder time' },
    },
    remindAt: { type: Date, default: null },
    reminderSent: { type: Boolean, default: false },
    holidayKey: { type: String },
  },
  { timestamps: true },
);

eventSchema.index({ calendar: 1, start: 1, end: 1 });

eventSchema.index({ 'invitees.user': 1 });
eventSchema.index({ 'invitees.email': 1 });

eventSchema.index(
  { calendar: 1, holidayKey: 1 },
  { unique: true, partialFilterExpression: { holidayKey: { $type: 'string' } } },
);

eventSchema.index(
  { remindAt: 1 },
  { partialFilterExpression: { reminderSent: false, remindAt: { $type: 'date' } } },
);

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

  if (this.isNew || this.isModified('start') || this.isModified('reminderMinutes')) {
    this.remindAt = this.reminderMinutes === null || this.reminderMinutes === undefined
      ? null
      : new Date(this.start.getTime() - this.reminderMinutes * 60_000);
    this.reminderSent = false;
  }
});

eventSchema.set('toJSON', {
  transform(doc, {
    __v, holidayKey, remindAt, reminderSent, ...rest
  }) {
    return rest;
  },
});

export const Event = mongoose.model('Event', eventSchema);

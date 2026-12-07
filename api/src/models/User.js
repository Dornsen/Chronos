import mongoose from 'mongoose';
import {
  DEFAULT_FEELINGS, DEFAULT_REGION, EMAIL_REGEX, LOGIN_REGEX,
} from '../config/constants.js';
import { isValidTimeZone } from '../utils/dates.js';

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [EMAIL_REGEX, 'Email is invalid'],
    },
    // Required on registration (checked in authService), not here: users created
    // before logins existed have none. `sparse` lets many of them coexist
    // under the unique index.
    login: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
      match: [LOGIN_REGEX, 'Login must be 3-30 characters: latin letters, digits or _'],
    },
    // Never returned by default; select it explicitly on login.
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    // Tokens issued before it are rejected: changing the password signs out other sessions.
    passwordChangedAt: { type: Date, select: false },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [50, 'Name must be at most 50 characters'],
    },
    // ISO 3166-1 alpha-2 country code, used to pick national holidays.
    region: {
      type: String,
      default: DEFAULT_REGION,
      uppercase: true,
      trim: true,
      match: [/^[A-Z]{2}$/, 'Region must be a 2-letter country code'],
    },
    avatar: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    // IANA time zone from the browser ("Europe/Kyiv"). Decides what "today" is for
    // the mood tracker. Not set: UTC.
    timezone: {
      type: String,
      validate: { validator: isValidTimeZone, message: 'Unknown time zone' },
    },
    settings: {
      // Mood tracker. enabled: false hides it everywhere; the history is kept.
      mood: {
        enabled: { type: Boolean, default: true },
        showOnMonth: { type: Boolean, default: true },
        yearMap: { type: Boolean, default: true },
        checkIn: { type: Boolean, default: true }, // the evening "how was today?" card
        checkInTime: { type: String, default: '21:00' }, // HH:mm, local
        feelings: { type: [String], default: () => [...DEFAULT_FEELINGS] },
      },
    },
    // false until the link from the confirmation letter is opened; login is refused till then.
    // Accounts created before this field existed are marked true on server start.
    emailVerified: { type: Boolean, default: false },
    // Confirmation link: only the SHA-256 of the token is stored, so a leaked database
    // does not give working links. Never returned by default.
    emailVerifyTokenHash: { type: String, select: false },
    emailVerifyExpires: { type: Date, select: false },
    emailVerifySentAt: { type: Date, select: false },
  },
  { timestamps: true },
);

userSchema.set('toJSON', {
  // Secrets and internal fields never leave the server.
  transform(doc, {
    __v,
    passwordHash,
    passwordChangedAt,
    emailVerifyTokenHash,
    emailVerifyExpires,
    emailVerifySentAt,
    ...rest
  }) {
    return rest;
  },
});

// Looked up when the confirmation link is opened.
userSchema.index({ emailVerifyTokenHash: 1 }, { sparse: true });

export const User = mongoose.model('User', userSchema);

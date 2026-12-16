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
    login: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
      match: [LOGIN_REGEX, 'Login must be 3-30 characters: latin letters, digits or _'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    passwordChangedAt: { type: Date, select: false },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [50, 'Name must be at most 50 characters'],
    },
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
    timezone: {
      type: String,
      validate: { validator: isValidTimeZone, message: 'Unknown time zone' },
    },
    settings: {
      mood: {
        enabled: { type: Boolean, default: true },
        showOnMonth: { type: Boolean, default: true },
        yearMap: { type: Boolean, default: true },
        checkIn: { type: Boolean, default: true },
        checkInTime: { type: String, default: '21:00' },
        feelings: { type: [String], default: () => [...DEFAULT_FEELINGS] },
      },
    },
    emailVerified: { type: Boolean, default: false },
    emailVerifyTokenHash: { type: String, select: false },
    emailVerifyExpires: { type: Date, select: false },
    emailVerifySentAt: { type: Date, select: false },
  },
  { timestamps: true },
);

userSchema.set('toJSON', {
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

userSchema.index({ emailVerifyTokenHash: 1 }, { sparse: true });

export const User = mongoose.model('User', userSchema);

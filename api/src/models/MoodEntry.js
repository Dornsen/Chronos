import mongoose from 'mongoose';
import { MOOD_MAX_LEVEL, MOOD_MIN_LEVEL } from '../config/constants.js';

/*
 * One mood record per user and day.
 * date is the user's local calendar day as "YYYY-MM-DD", not a moment in time:
 * a Date in UTC would move the day for users in other time zones, and strings
 * compare as ranges ($gte / $lte) without conversions.
 */
const moodEntrySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true,
    },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    level: {
      type: Number,
      required: true,
      min: MOOD_MIN_LEVEL,
      max: MOOD_MAX_LEVEL,
      validate: { validator: Number.isInteger, message: 'Level must be a whole number' },
    },
    // Tags from the user's own list (settings.mood.feelings).
    feelings: { type: [String], default: [] },
  },
  { timestamps: true },
);

moodEntrySchema.index({ user: 1, date: 1 }, { unique: true });

moodEntrySchema.set('toJSON', {
  // The owner is always the current user: no need to send it back.
  transform: (doc, { date, level, feelings }) => ({ date, level, feelings }),
});

export const MoodEntry = mongoose.model('MoodEntry', moodEntrySchema);

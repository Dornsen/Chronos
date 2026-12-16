import mongoose from 'mongoose';
import { MOOD_MAX_LEVEL, MOOD_MIN_LEVEL } from '../config/constants.js';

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
    feelings: { type: [String], default: [] },
  },
  { timestamps: true },
);

moodEntrySchema.index({ user: 1, date: 1 }, { unique: true });

moodEntrySchema.set('toJSON', {
  transform: (doc, { date, level, feelings }) => ({ date, level, feelings }),
});

export const MoodEntry = mongoose.model('MoodEntry', moodEntrySchema);

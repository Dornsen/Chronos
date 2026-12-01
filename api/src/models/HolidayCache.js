import mongoose from 'mongoose';

// One holiday as we keep it: only what the calendar needs.
const holidaySchema = new mongoose.Schema(
  {
    date: { type: String, required: true }, // "YYYY-MM-DD"
    name: { type: String, required: true }, // English name
    localName: { type: String, required: true }, // e.g. "Великдень"
  },
  { _id: false },
);

/**
 * Answers of the holidays API, one document per (country, year).
 * Shared by all users of a country, so Nager is asked about UA-2026 once,
 * not once per user. Also the fallback when Nager is down.
 */
const holidayCacheSchema = new mongoose.Schema({
  country: { type: String, required: true },
  year: { type: Number, required: true },
  holidays: { type: [holidaySchema], default: [] },
  fetchedAt: { type: Date, required: true },
});

holidayCacheSchema.index({ country: 1, year: 1 }, { unique: true });

export const HolidayCache = mongoose.model('HolidayCache', holidayCacheSchema);

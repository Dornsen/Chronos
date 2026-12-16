import mongoose from 'mongoose';

const holidaySchema = new mongoose.Schema(
  {
    date: { type: String, required: true },
    name: { type: String, required: true },
    localName: { type: String, required: true },
  },
  { _id: false },
);

const holidayCacheSchema = new mongoose.Schema({
  country: { type: String, required: true },
  year: { type: Number, required: true },
  holidays: { type: [holidaySchema], default: [] },
  fetchedAt: { type: Date, required: true },
});

holidayCacheSchema.index({ country: 1, year: 1 }, { unique: true });

export const HolidayCache = mongoose.model('HolidayCache', holidayCacheSchema);

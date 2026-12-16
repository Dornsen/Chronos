import mongoose from 'mongoose';
import { MAX_NOTE_LENGTH, NOTE_TARGETS } from '../config/constants.js';

const noteSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true,
    },
    target: { type: String, enum: NOTE_TARGETS, required: true },
    date: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
    calendar: { type: mongoose.Schema.Types.ObjectId, ref: 'Calendar' },
    text: {
      type: String,
      required: [true, 'Text is required'],
      trim: true,
      maxlength: [MAX_NOTE_LENGTH, `Text must be at most ${MAX_NOTE_LENGTH} characters`],
    },
  },
  { timestamps: true },
);

noteSchema.index({ author: 1, target: 1, date: 1 });
noteSchema.index({ event: 1 });
noteSchema.index({ calendar: 1, target: 1 });

noteSchema.set('toJSON', {
  transform: (doc, { __v, ...rest }) => rest,
});

export const Note = mongoose.model('Note', noteSchema);

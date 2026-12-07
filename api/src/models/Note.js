import mongoose from 'mongoose';
import { MAX_NOTE_LENGTH, NOTE_TARGETS } from '../config/constants.js';

/*
 * A personal note on a day, an event or a calendar. Only its author sees it.
 * - target 'day': date ("YYYY-MM-DD", the author's local day);
 * - target 'event': event + calendar (a copy of the event's calendar, so that
 *   deleting a calendar or leaving it can remove the notes in one query);
 * - target 'calendar': calendar.
 */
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

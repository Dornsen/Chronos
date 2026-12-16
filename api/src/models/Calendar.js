import mongoose from 'mongoose';
import {
  DEFAULT_CALENDAR_COLOR,
  HEX_COLOR_REGEX,
  MEMBER_ROLES,
} from '../config/constants.js';

const colorField = {
  type: String,
  match: [HEX_COLOR_REGEX, 'Color must be a hex value like #3b82f6'],
};

const memberSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: MEMBER_ROLES, required: true },
    eventColor: colorField,
    hidden: { type: Boolean, default: false },
  },
  { _id: false },
);

const calendarSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Calendar name is required'],
      trim: true,
      minlength: [1, 'Calendar name is required'],
      maxlength: [100, 'Calendar name must be at most 100 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description must be at most 500 characters'],
      default: '',
    },
    color: { ...colorField, default: DEFAULT_CALENDAR_COLOR },
    isMain: { type: Boolean, default: false },
    isHolidays: { type: Boolean, default: false },
    holidayCountry: { type: String, uppercase: true },
    holidayYears: { type: [Number], default: undefined },
    members: { type: [memberSchema], default: [] },
  },
  { timestamps: true },
);

calendarSchema.index({ 'members.user': 1 });

calendarSchema.path('members').validate((members) => {
  const owners = members.filter((m) => m.role === 'owner');
  return owners.length === 1;
}, 'Calendar must have exactly one owner');

calendarSchema.path('members').validate((members) => {
  const ids = members.map((m) => String(m.user));
  return new Set(ids).size === ids.length;
}, 'A user can be a member of a calendar only once');

calendarSchema.pre('validate', function checkMainCalendar() {
  if (this.isMain && this.isHolidays) {
    this.invalidate('isHolidays', 'Main calendar cannot be a holidays calendar');
  }
  if (this.isMain && this.members.some((m) => m.hidden)) {
    this.invalidate('members', 'Main calendar cannot be hidden');
  }
});

calendarSchema.virtual('owner').get(function getOwner() {
  return this.members.find((m) => m.role === 'owner')?.user;
});

calendarSchema.methods.getMember = function getMember(userId) {
  return this.members.find((m) => String(m.user?._id ?? m.user) === String(userId));
};

calendarSchema.methods.roleOf = function roleOf(userId) {
  return this.getMember(userId)?.role ?? null;
};

calendarSchema.set('toJSON', {
  virtuals: true,
  transform(doc, {
    id, __v, holidayCountry, holidayYears, ...rest
  }) {
    return rest;
  },
});

export const Calendar = mongoose.model('Calendar', calendarSchema);

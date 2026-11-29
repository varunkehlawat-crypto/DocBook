const mongoose = require('mongoose');
const HttpError = require('../utils/httpError');
const {
  WEEKDAYS,
  TIME_REGEX,
  DEFAULT_WEEKLY_AVAILABILITY,
  parseTimeToMinutes,
} = require('../utils/slots');

const availabilitySchema = new mongoose.Schema(
  {
    day: {
      type: String,
      required: [true, 'Day is required'],
      enum: { values: WEEKDAYS, message: '{VALUE} is not a valid weekday' },
    },
    startTime: {
      type: String,
      required: [true, 'Start time is required'],
      match: [TIME_REGEX, 'Start time must be in HH:MM format'],
    },
    endTime: {
      type: String,
      required: [true, 'End time is required'],
      match: [TIME_REGEX, 'End time must be in HH:MM format'],
      validate: {
        validator(value) {
          const start = parseTimeToMinutes(this.startTime);
          const end = parseTimeToMinutes(value);
          return start === null || end === null || end > start;
        },
        message: 'End time must be after start time',
      },
    },
    slotDuration: {
      type: Number,
      default: 30,
      min: [10, 'Slot duration must be at least 10 minutes'],
      max: [120, 'Slot duration cannot exceed 120 minutes'],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { _id: false }
);

const doctorProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Doctor profile must belong to a user'],
      unique: true,
    },
    specialisation: {
      type: String,
      required: [true, 'Specialisation is required'],
      trim: true,
      maxlength: [60, 'Specialisation cannot exceed 60 characters'],
    },
    experienceYears: {
      type: Number,
      default: 0,
      min: [0, 'Experience cannot be negative'],
      max: [60, 'Experience looks too high'],
    },
    consultationFee: {
      type: Number,
      default: 0,
      min: [0, 'Consultation fee cannot be negative'],
    },
    bio: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Bio cannot exceed 500 characters'],
    },
    weeklyAvailability: {
      type: [availabilitySchema],
      default: () => DEFAULT_WEEKLY_AVAILABILITY.map((item) => ({ ...item })),
      validate: {
        validator: (list) => new Set(list.map((item) => item.day)).size === list.length,
        message: 'Each weekday can only appear once in weeklyAvailability',
      },
    },
  },
  { timestamps: true }
);

// Case-insensitive index so specialisation filters stay fast regardless of casing.
doctorProfileSchema.index({ specialisation: 1 }, { collation: { locale: 'en', strength: 2 } });

doctorProfileSchema.statics.findForUser = async function findForUser(userId) {
  const profile = await this.findOne({ user: userId });
  if (!profile) throw new HttpError(404, 'Doctor profile not found for this account');
  return profile;
};

module.exports = mongoose.model('DoctorProfile', doctorProfileSchema);

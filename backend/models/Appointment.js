const mongoose = require('mongoose');
const { DATE_REGEX, TIME_REGEX } = require('../utils/slots');

const STATUSES = ['booked', 'completed', 'cancelled'];

const appointmentSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient is required'],
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DoctorProfile',
      required: [true, 'Doctor is required'],
    },
    date: {
      type: String,
      required: [true, 'Date is required'],
      match: [DATE_REGEX, 'Date must be in YYYY-MM-DD format'],
    },
    timeSlot: {
      type: String,
      required: [true, 'Time slot is required'],
      match: [TIME_REGEX, 'Time slot must be in HH:MM format'],
    },
    reason: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Reason cannot exceed 300 characters'],
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Notes cannot exceed 500 characters'],
    },
    status: {
      type: String,
      enum: { values: STATUSES, message: 'Status must be booked, completed or cancelled' },
      default: 'booked',
    },
  },
  { timestamps: true }
);

// Only one *booked* appointment may hold a doctor/date/slot. Cancelled rows are ignored,
// so a cancelled slot can be booked again.
appointmentSchema.index(
  { doctor: 1, date: 1, timeSlot: 1 },
  { unique: true, partialFilterExpression: { status: 'booked' } }
);
appointmentSchema.index({ patient: 1, date: 1 });
appointmentSchema.index({ date: 1, status: 1 });

appointmentSchema.statics.STATUSES = STATUSES;

module.exports = mongoose.model('Appointment', appointmentSchema);

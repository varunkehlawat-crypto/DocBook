const mongoose = require('mongoose');
const Appointment = require('../models/Appointment');
const DoctorProfile = require('../models/DoctorProfile');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const { getSlotError, getTodayDateString } = require('../utils/slots');

const DOCTOR_POPULATE = {
  path: 'doctor',
  select: 'specialisation consultationFee user',
  populate: { path: 'user', select: 'name email' },
};
const PATIENT_POPULATE = { path: 'patient', select: 'name email' };

async function loadAppointment(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid appointment id');
  const appointment = await Appointment.findById(id);
  if (!appointment) throw new HttpError(404, 'Appointment not found');
  return appointment;
}

async function assertCanManage(appointment, user) {
  if (user.role === 'admin') return;
  if (user.role === 'patient' && appointment.patient.equals(user._id)) return;
  if (user.role === 'doctor') {
    const profile = await DoctorProfile.findForUser(user._id);
    if (appointment.doctor.equals(profile._id)) return;
  }
  throw new HttpError(403, 'You can only manage your own appointments');
}

async function assertPatientIsFree(patientId, date, timeSlot, ignoreId) {
  const clash = await Appointment.exists({
    patient: patientId,
    date,
    timeSlot,
    status: 'booked',
    ...(ignoreId ? { _id: { $ne: ignoreId } } : {}),
  });
  if (clash) throw new HttpError(409, 'You already have another appointment at this time');
}

// POST /api/appointments
const bookAppointment = asyncHandler(async (req, res) => {
  const { doctorId, date, timeSlot, reason } = req.body || {};

  const errors = {};
  if (!doctorId) errors.doctorId = 'doctorId is required';
  if (!date) errors.date = 'date is required';
  if (!timeSlot) errors.timeSlot = 'timeSlot is required';
  if (Object.keys(errors).length) throw new HttpError(400, 'Missing booking details', errors);
  if (!mongoose.isValidObjectId(doctorId)) throw new HttpError(400, 'Invalid doctorId');

  const doctor = await DoctorProfile.findById(doctorId);
  if (!doctor) throw new HttpError(404, 'Doctor not found');

  const slotError = getSlotError(doctor.weeklyAvailability, date, timeSlot);
  if (slotError) throw new HttpError(400, slotError);

  await assertPatientIsFree(req.user._id, date, timeSlot);

  // The partial unique index on { doctor, date, timeSlot } rejects a double booking
  // with a duplicate key error, which the error handler turns into a 409.
  const appointment = await Appointment.create({
    patient: req.user._id,
    doctor: doctor._id,
    date,
    timeSlot,
    reason,
  });

  await appointment.populate(DOCTOR_POPULATE);
  res.status(201).json({ message: 'Appointment booked', appointment });
});

// GET /api/appointments/my
const getMyAppointments = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;

  let query;
  if (req.user.role === 'patient') {
    query = Appointment.find({ ...filter, patient: req.user._id }).populate(DOCTOR_POPULATE);
  } else {
    const profile = await DoctorProfile.findForUser(req.user._id);
    query = Appointment.find({ ...filter, doctor: profile._id }).populate(PATIENT_POPULATE);
  }

  const appointments = await query.sort({ date: 1, timeSlot: 1 });
  res.json({ count: appointments.length, appointments });
});

// PATCH /api/appointments/:id/cancel
const cancelAppointment = asyncHandler(async (req, res) => {
  const appointment = await loadAppointment(req.params.id);
  await assertCanManage(appointment, req.user);

  const updated = await Appointment.findOneAndUpdate(
    { _id: appointment._id, status: 'booked' },
    { $set: { status: 'cancelled' } },
    { returnDocument: 'after' }
  ).populate([DOCTOR_POPULATE, PATIENT_POPULATE]);

  if (!updated) {
    throw new HttpError(400, `Cannot cancel an appointment that is ${appointment.status}`);
  }
  res.json({ message: 'Appointment cancelled', appointment: updated });
});

// PATCH /api/appointments/:id/reschedule
const rescheduleAppointment = asyncHandler(async (req, res) => {
  const { date, timeSlot } = req.body || {};
  if (!date || !timeSlot) throw new HttpError(400, 'New date and timeSlot are required');

  const appointment = await loadAppointment(req.params.id);
  await assertCanManage(appointment, req.user);

  if (appointment.status !== 'booked') {
    throw new HttpError(400, `Cannot reschedule an appointment that is ${appointment.status}`);
  }
  if (appointment.date === date && appointment.timeSlot === timeSlot) {
    throw new HttpError(400, 'Please choose a different date or time slot');
  }

  const doctor = await DoctorProfile.findById(appointment.doctor);
  if (!doctor) throw new HttpError(404, 'Doctor not found');

  const slotError = getSlotError(doctor.weeklyAvailability, date, timeSlot);
  if (slotError) throw new HttpError(400, slotError);

  await assertPatientIsFree(appointment.patient, date, timeSlot, appointment._id);

  // Single atomic update. If another booking already holds the new slot the unique index
  // throws a duplicate key error (409) and the original appointment is left untouched.
  const updated = await Appointment.findOneAndUpdate(
    { _id: appointment._id, status: 'booked' },
    { $set: { date, timeSlot } },
    { returnDocument: 'after', runValidators: true }
  ).populate(DOCTOR_POPULATE);

  if (!updated) throw new HttpError(409, 'Appointment was changed by someone else, please refresh');
  res.json({ message: 'Appointment rescheduled', appointment: updated });
});

// PATCH /api/appointments/:id/status
const updateAppointmentStatus = asyncHandler(async (req, res) => {
  const { status, notes } = req.body || {};
  if (!['completed', 'cancelled'].includes(status)) {
    throw new HttpError(400, "Status must be either 'completed' or 'cancelled'");
  }

  const appointment = await loadAppointment(req.params.id);
  await assertCanManage(appointment, req.user);

  if (appointment.status !== 'booked') {
    throw new HttpError(400, `Appointment is already ${appointment.status}`);
  }
  if (status === 'completed' && appointment.date > getTodayDateString()) {
    throw new HttpError(400, 'A future appointment cannot be marked as completed');
  }

  const update = { status };
  if (typeof notes === 'string') update.notes = notes;

  const updated = await Appointment.findOneAndUpdate(
    { _id: appointment._id, status: 'booked' },
    { $set: update },
    { returnDocument: 'after', runValidators: true }
  ).populate(PATIENT_POPULATE);

  if (!updated) throw new HttpError(409, 'Appointment was changed by someone else, please refresh');
  res.json({ message: `Appointment marked as ${status}`, appointment: updated });
});

module.exports = {
  bookAppointment,
  getMyAppointments,
  cancelAppointment,
  rescheduleAppointment,
  updateAppointmentStatus,
};

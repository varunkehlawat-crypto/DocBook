const mongoose = require('mongoose');
const User = require('../models/User');
const DoctorProfile = require('../models/DoctorProfile');
const Appointment = require('../models/Appointment');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const {
  getTodayDateString,
  getCurrentTimeString,
  getWeekdayFromDate,
  generateTimeSlotsForDay,
  normalizeAvailability,
} = require('../utils/slots');

const CASE_INSENSITIVE = { locale: 'en', strength: 2 };
const USER_FIELDS = 'name email';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const byDoctorName = (a, b) => (a.user?.name || '').localeCompare(b.user?.name || '');

function assertObjectId(id, label = 'id') {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, `Invalid ${label}`);
}

// GET /api/doctors?search=&specialisation=
const listDoctors = asyncHandler(async (req, res) => {
  const search = (req.query.search || '').trim();
  const specialisation = (req.query.specialisation || '').trim();
  const filter = {};

  if (specialisation && specialisation.toLowerCase() !== 'all') {
    filter.specialisation = specialisation;
  }

  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    const matchingUsers = await User.find({ role: 'doctor', name: pattern }).select('_id');
    filter.$or = [{ user: { $in: matchingUsers.map((u) => u._id) } }, { specialisation: pattern }];
  }

  const doctors = await DoctorProfile.find(filter)
    .collation(CASE_INSENSITIVE)
    .populate('user', USER_FIELDS);

  doctors.sort(byDoctorName);
  res.json({ count: doctors.length, doctors });
});

// GET /api/doctors/specialisations
const listSpecialisations = asyncHandler(async (req, res) => {
  const specialisations = await DoctorProfile.distinct('specialisation');
  specialisations.sort((a, b) => a.localeCompare(b));
  res.json({ specialisations });
});

// GET /api/doctors/:id
const getDoctor = asyncHandler(async (req, res) => {
  assertObjectId(req.params.id, 'doctor id');
  const doctor = await DoctorProfile.findById(req.params.id).populate('user', USER_FIELDS);
  if (!doctor) throw new HttpError(404, 'Doctor not found');
  res.json({ doctor });
});

// GET /api/doctors/:id/slots?date=YYYY-MM-DD
const getAvailableSlots = asyncHandler(async (req, res) => {
  assertObjectId(req.params.id, 'doctor id');
  const { date } = req.query;
  const day = getWeekdayFromDate(date);
  if (!day) throw new HttpError(400, 'A valid date query parameter (YYYY-MM-DD) is required');

  const doctor = await DoctorProfile.findById(req.params.id);
  if (!doctor) throw new HttpError(404, 'Doctor not found');

  const booked = await Appointment.find({ doctor: doctor._id, date, status: 'booked' }).select(
    'timeSlot'
  );
  const bookedTimes = new Set(booked.map((appt) => appt.timeSlot));

  const today = getTodayDateString();
  const nowTime = getCurrentTimeString();
  const slots = generateTimeSlotsForDay(doctor.weeklyAvailability, day).map((time) => ({
    time,
    isBooked: bookedTimes.has(time),
    isPast: date < today || (date === today && time <= nowTime),
  }));

  res.json({
    doctorId: doctor._id,
    date,
    day,
    slots,
    available: slots.filter((s) => !s.isBooked && !s.isPast).map((s) => s.time),
  });
});

// GET /api/doctors/me
const getMyProfile = asyncHandler(async (req, res) => {
  const profile = await DoctorProfile.findForUser(req.user._id);
  await profile.populate('user', USER_FIELDS);
  res.json({ profile });
});

function applyAvailability(profile, weeklyAvailability) {
  const { items, error } = normalizeAvailability(weeklyAvailability);
  if (error) throw new HttpError(400, error, { weeklyAvailability: error });
  profile.weeklyAvailability = items;
}

// PUT /api/doctors/me
const updateMyProfile = asyncHandler(async (req, res) => {
  const profile = await DoctorProfile.findForUser(req.user._id);
  const { specialisation, experienceYears, consultationFee, bio, weeklyAvailability } =
    req.body || {};

  if (specialisation !== undefined) profile.specialisation = String(specialisation).trim();
  if (experienceYears !== undefined) profile.experienceYears = experienceYears;
  if (consultationFee !== undefined) profile.consultationFee = consultationFee;
  if (bio !== undefined) profile.bio = bio;
  if (weeklyAvailability !== undefined) applyAvailability(profile, weeklyAvailability);

  await profile.save();
  await profile.populate('user', USER_FIELDS);
  res.json({ message: 'Profile updated', profile });
});

// PUT /api/doctors/me/availability
const updateMyAvailability = asyncHandler(async (req, res) => {
  const { weeklyAvailability } = req.body || {};
  if (weeklyAvailability === undefined) {
    throw new HttpError(400, 'weeklyAvailability is required');
  }

  const profile = await DoctorProfile.findForUser(req.user._id);
  applyAvailability(profile, weeklyAvailability);
  await profile.save();
  res.json({ message: 'Availability updated', weeklyAvailability: profile.weeklyAvailability });
});

// GET /api/doctors/me/dashboard
const getDashboard = asyncHandler(async (req, res) => {
  const profile = await DoctorProfile.findForUser(req.user._id);
  const today = getTodayDateString();

  const appointments = await Appointment.find({ doctor: profile._id })
    .populate('patient', USER_FIELDS)
    .sort({ date: 1, timeSlot: 1 })
    .lean();

  const todayList = appointments.filter((a) => a.date === today);
  const upcoming = appointments.filter((a) => a.date > today);
  const past = appointments.filter((a) => a.date < today).reverse();

  res.json({
    todayDate: today,
    stats: {
      today: todayList.length,
      upcomingBooked: upcoming.filter((a) => a.status === 'booked').length,
      completed: appointments.filter((a) => a.status === 'completed').length,
      cancelled: appointments.filter((a) => a.status === 'cancelled').length,
    },
    today: todayList,
    upcoming,
    past,
  });
});

module.exports = {
  listDoctors,
  listSpecialisations,
  getDoctor,
  getAvailableSlots,
  getMyProfile,
  updateMyProfile,
  updateMyAvailability,
  getDashboard,
};

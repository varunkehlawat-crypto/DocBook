const mongoose = require('mongoose');
const User = require('../models/User');
const DoctorProfile = require('../models/DoctorProfile');
const Appointment = require('../models/Appointment');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const { getTodayDateString, DATE_REGEX } = require('../utils/slots');

const pad = (n) => String(n).padStart(2, '0');

const countByStatus = (status) => ({ $sum: { $cond: [{ $eq: ['$status', status] }, 1, 0] } });

const cancellationRate = {
  $cond: [
    { $gt: ['$total', 0] },
    { $round: [{ $multiply: [{ $divide: ['$cancelled', '$total'] }, 100] }, 1] },
    0,
  ],
};

const statusTotals = {
  total: { $sum: 1 },
  booked: countByStatus('booked'),
  completed: countByStatus('completed'),
  cancelled: countByStatus('cancelled'),
};

// GET /api/admin/overview
const getOverview = asyncHandler(async (req, res) => {
  const today = getTodayDateString();

  const [doctors, patients, statusRows, todayCount, upcomingCount, recent] = await Promise.all([
    DoctorProfile.countDocuments(),
    User.countDocuments({ role: 'patient' }),
    Appointment.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Appointment.countDocuments({ date: today, status: 'booked' }),
    Appointment.countDocuments({ date: { $gt: today }, status: 'booked' }),
    Appointment.find()
      .sort({ createdAt: -1 })
      .limit(8)
      .populate('patient', 'name email')
      .populate({ path: 'doctor', select: 'specialisation user', populate: { path: 'user', select: 'name' } }),
  ]);

  const appointments = { total: 0, booked: 0, completed: 0, cancelled: 0 };
  for (const row of statusRows) {
    appointments[row._id] = row.count;
    appointments.total += row.count;
  }

  res.json({
    todayDate: today,
    totals: { doctors, patients, appointments },
    todayBooked: todayCount,
    upcomingBooked: upcomingCount,
    recentAppointments: recent,
  });
});

// GET /api/admin/doctors
const listDoctors = asyncHandler(async (req, res) => {
  const [doctors, counts] = await Promise.all([
    DoctorProfile.find().populate('user', 'name email createdAt').lean(),
    Appointment.aggregate([{ $group: { _id: '$doctor', ...statusTotals } }]),
  ]);

  const countMap = new Map(counts.map((row) => [String(row._id), row]));
  const rows = doctors
    .map((doc) => {
      const c = countMap.get(String(doc._id));
      return {
        ...doc,
        appointmentCounts: {
          total: c?.total || 0,
          booked: c?.booked || 0,
          completed: c?.completed || 0,
          cancelled: c?.cancelled || 0,
        },
      };
    })
    .sort((a, b) => (a.user?.name || '').localeCompare(b.user?.name || ''));

  res.json({ count: rows.length, doctors: rows });
});

// GET /api/admin/patients
const listPatients = asyncHandler(async (req, res) => {
  const [patients, counts] = await Promise.all([
    User.find({ role: 'patient' }).sort({ name: 1 }).lean(),
    Appointment.aggregate([{ $group: { _id: '$patient', total: { $sum: 1 } } }]),
  ]);

  const countMap = new Map(counts.map((row) => [String(row._id), row.total]));
  const rows = patients.map(({ password, refreshToken, __v, ...patient }) => ({
    ...patient,
    appointmentCount: countMap.get(String(patient._id)) || 0,
  }));

  res.json({ count: rows.length, patients: rows });
});

// GET /api/admin/appointments?status=&date=&doctorId=
const listAppointments = asyncHandler(async (req, res) => {
  const { status, date, doctorId } = req.query;
  const filter = {};

  if (status) {
    if (!Appointment.STATUSES.includes(status)) throw new HttpError(400, 'Invalid status filter');
    filter.status = status;
  }
  if (date) {
    if (!DATE_REGEX.test(date)) throw new HttpError(400, 'date must be YYYY-MM-DD');
    filter.date = date;
  }
  if (doctorId) {
    if (!mongoose.isValidObjectId(doctorId)) throw new HttpError(400, 'Invalid doctorId');
    filter.doctor = doctorId;
  }

  const appointments = await Appointment.find(filter)
    .sort({ date: -1, timeSlot: -1 })
    .limit(200)
    .populate('patient', 'name email')
    .populate({ path: 'doctor', select: 'specialisation user', populate: { path: 'user', select: 'name' } });

  res.json({ count: appointments.length, appointments });
});

// GET /api/admin/reports/monthly?month=MM&year=YYYY
const getMonthlyReport = asyncHandler(async (req, res) => {
  const now = new Date();
  const month = req.query.month ? Number(req.query.month) : now.getMonth() + 1;
  const year = req.query.year ? Number(req.query.year) : now.getFullYear();

  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new HttpError(400, 'month must be a number between 1 and 12');
  }
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new HttpError(400, 'year must be a four digit year');
  }

  const start = `${year}-${pad(month)}-01`;
  const end = month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`;

  const [result] = await Appointment.aggregate([
    { $match: { date: { $gte: start, $lt: end } } },
    {
      $facet: {
        perDoctor: [
          { $group: { _id: '$doctor', ...statusTotals } },
          {
            $lookup: {
              from: DoctorProfile.collection.name,
              localField: '_id',
              foreignField: '_id',
              as: 'profile',
            },
          },
          { $unwind: '$profile' },
          {
            $lookup: {
              from: User.collection.name,
              localField: 'profile.user',
              foreignField: '_id',
              as: 'doctorUser',
            },
          },
          { $unwind: '$doctorUser' },
          {
            $project: {
              _id: 0,
              doctorId: '$_id',
              doctorName: '$doctorUser.name',
              email: '$doctorUser.email',
              specialisation: '$profile.specialisation',
              total: 1,
              booked: 1,
              completed: 1,
              cancelled: 1,
              cancellationRate,
            },
          },
          { $sort: { total: -1, doctorName: 1 } },
        ],
        overall: [
          { $group: { _id: null, ...statusTotals } },
          {
            $project: {
              _id: 0,
              total: 1,
              booked: 1,
              completed: 1,
              cancelled: 1,
              cancellationRate,
            },
          },
        ],
      },
    },
  ]);

  res.json({
    month,
    year,
    period: { from: start, to: end },
    overall: result.overall[0] || {
      total: 0,
      booked: 0,
      completed: 0,
      cancelled: 0,
      cancellationRate: 0,
    },
    perDoctor: result.perDoctor,
  });
});

module.exports = { getOverview, listDoctors, listPatients, listAppointments, getMonthlyReport };

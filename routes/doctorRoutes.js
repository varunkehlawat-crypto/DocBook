const express = require('express');
const DoctorProfile = require('../models/DoctorProfile');
const Appointment = require('../models/Appointment');
const { protect, authorize } = require('../middleware/auth');
const {
  WEEKDAYS,
  parseTimeToMinutes,
  getWeekdayFromDate,
  generateTimeSlotsForDay,
} = require('../utils/slots');

const router = express.Router();

// GET /api/doctors?specialisation=
router.get('/', async (req, res) => {
  try {
    const { specialisation } = req.query;
    const filter = {};

    if (specialisation && specialisation.trim() && specialisation.trim().toLowerCase() !== 'all') {
      filter.specialisation = { $regex: new RegExp(`^${specialisation.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') };
    }

    const doctors = await DoctorProfile.find(filter)
      .populate('userId', 'name email')
      .sort({ specialisation: 1 });

    return res.json({ doctors });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Failed to load doctors.' });
  }
});

// GET /api/doctors/me (Doctor only)
router.get('/me', protect, authorize('doctor'), async (req, res) => {
  try {
    const profile = await DoctorProfile.findOne({ userId: req.user.id }).populate(
      'userId',
      'name email'
    );
    if (!profile) {
      return res.status(404).json({ message: 'Doctor profile not found.' });
    }
    return res.json({ profile });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Failed to fetch doctor profile.' });
  }
});

// PUT /api/doctors/profile (Doctor only)
router.put('/profile', protect, authorize('doctor'), async (req, res) => {
  try {
    const { specialisation, weeklyAvailability } = req.body;

    const profile = await DoctorProfile.findOne({ userId: req.user.id });
    if (!profile) {
      return res.status(404).json({ message: 'Doctor profile not found.' });
    }

    if (specialisation !== undefined) {
      if (!String(specialisation).trim()) {
        return res.status(400).json({ message: 'Specialisation cannot be empty.' });
      }
      profile.specialisation = String(specialisation).trim();
    }

    if (weeklyAvailability !== undefined) {
      if (!Array.isArray(weeklyAvailability)) {
        return res.status(400).json({ message: 'weeklyAvailability must be an array.' });
      }

      const seenDays = new Set();
      const validated = [];
      for (const item of weeklyAvailability) {
        if (!WEEKDAYS.includes(item.day)) {
          return res.status(400).json({ message: `Invalid weekday: ${item.day}` });
        }
        if (seenDays.has(item.day)) {
          return res.status(400).json({ message: `Duplicate schedule for ${item.day}.` });
        }
        seenDays.add(item.day);

        const startMin = parseTimeToMinutes(item.startTime);
        const endMin = parseTimeToMinutes(item.endTime);
        const duration = Number(item.slotDuration);
        if (
          startMin === null ||
          endMin === null ||
          startMin >= endMin ||
          !Number.isFinite(duration) ||
          duration < 10 ||
          duration > 120
        ) {
          return res.status(400).json({
            message: `Invalid time range or slot duration for ${item.day}.`,
          });
        }

        validated.push({
          day: item.day,
          startTime: item.startTime,
          endTime: item.endTime,
          slotDuration: duration,
        });
      }

      profile.weeklyAvailability = validated;
    }

    await profile.save();
    await profile.populate('userId', 'name email');
    return res.json({ profile });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Failed to update doctor profile.' });
  }
});

// GET /api/doctors/:doctorId/slots?date=YYYY-MM-DD
router.get('/:doctorId/slots', async (req, res) => {
  try {
    const { doctorId } = req.params;
    const { date } = req.query;

    const dayName = getWeekdayFromDate(date);
    if (!dayName) {
      return res.status(400).json({ message: 'Valid date query param (YYYY-MM-DD) is required.' });
    }

    const doctor = await DoctorProfile.findById(doctorId);
    if (!doctor) {
      return res.status(404).json({ message: 'Doctor not found.' });
    }

    const generatedTimes = generateTimeSlotsForDay(doctor.weeklyAvailability, dayName);
    const bookedAppointments = await Appointment.find({
      doctorId,
      date,
      status: 'booked',
    }).select('timeSlot');

    const bookedSet = new Set(bookedAppointments.map((a) => a.timeSlot));
    const slots = generatedTimes.map((time) => ({
      time,
      isBooked: bookedSet.has(time),
    }));

    return res.json({ date, day: dayName, slots });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Failed to fetch time slots.' });
  }
});

module.exports = router;

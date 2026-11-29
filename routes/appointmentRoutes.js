const express = require('express');
const Appointment = require('../models/Appointment');
const DoctorProfile = require('../models/DoctorProfile');
const { protect, authorize } = require('../middleware/auth');
const {
  getWeekdayFromDate,
  getTodayDateString,
  generateTimeSlotsForDay,
} = require('../utils/slots');

const router = express.Router();

async function validateDoctorSlot(doctorId, date, timeSlot) {
  const dayName = getWeekdayFromDate(date);
  if (!dayName) {
    return { error: { status: 400, message: 'Date must be a valid YYYY-MM-DD string.' } };
  }

  const doctor = await DoctorProfile.findById(doctorId);
  if (!doctor) {
    return { error: { status: 404, message: 'Doctor not found.' } };
  }

  const validSlots = generateTimeSlotsForDay(doctor.weeklyAvailability, dayName);
  if (!validSlots.includes(timeSlot)) {
    return {
      error: {
        status: 400,
        message: `Time slot ${timeSlot} is not within doctor's ${dayName} availability.`,
      },
    };
  }

  return { doctor };
}

// POST /api/appointments (Patient only)
router.post('/', protect, authorize('patient'), async (req, res) => {
  try {
    const { doctorId, date, timeSlot } = req.body;
    if (!doctorId || !date || !timeSlot) {
      return res.status(400).json({ message: 'doctorId, date, and timeSlot are required.' });
    }

    const validation = await validateDoctorSlot(doctorId, date, timeSlot);
    if (validation.error) {
      return res.status(validation.error.status).json({ message: validation.error.message });
    }

    const appointment = await Appointment.create({
      patientId: req.user.id,
      doctorId,
      date,
      timeSlot,
      status: 'booked',
    });

    await appointment.populate({
      path: 'doctorId',
      select: 'specialisation userId',
      populate: { path: 'userId', select: 'name email' },
    });

    return res.status(201).json({ appointment });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: 'This slot is already booked.' });
    }
    return res.status(500).json({ message: err.message || 'Failed to book appointment.' });
  }
});

// GET /api/appointments/my (Patient or Doctor)
router.get('/my', protect, authorize('patient', 'doctor'), async (req, res) => {
  try {
    if (req.user.role === 'patient') {
      const appointments = await Appointment.find({ patientId: req.user.id })
        .populate({
          path: 'doctorId',
          select: 'specialisation userId',
          populate: { path: 'userId', select: 'name email' },
        })
        .sort({ date: 1, timeSlot: 1 });

      return res.json({ appointments });
    }

    const doctorProfile = await DoctorProfile.findOne({ userId: req.user.id });
    if (!doctorProfile) {
      return res.status(404).json({ message: 'Doctor profile not found.' });
    }

    const todayStr = getTodayDateString();
    const rawAppointments = await Appointment.find({ doctorId: doctorProfile._id })
      .populate('patientId', 'name email')
      .sort({ date: 1, timeSlot: 1 })
      .lean();

    const today = [];
    const upcoming = [];
    const past = [];

    const appointments = rawAppointments.map((appt) => {
      let bucket = 'past';
      if (appt.date === todayStr) {
        bucket = 'today';
        today.push({ ...appt, bucket });
      } else if (appt.date > todayStr) {
        bucket = 'upcoming';
        upcoming.push({ ...appt, bucket });
      } else {
        past.push({ ...appt, bucket });
      }
      return { ...appt, bucket };
    });

    return res.json({ appointments, today, upcoming, past, todayDate: todayStr });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Failed to fetch appointments.' });
  }
});

// PATCH /api/appointments/:id/cancel (Patient or Doctor)
router.patch('/:id/cancel', protect, authorize('patient', 'doctor'), async (req, res) => {
  try {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found.' });
    }

    if (req.user.role === 'patient') {
      if (appointment.patientId.toString() !== req.user.id) {
        return res.status(403).json({ message: 'You can only cancel your own appointments.' });
      }
    } else {
      const doctorProfile = await DoctorProfile.findOne({ userId: req.user.id });
      if (!doctorProfile || appointment.doctorId.toString() !== doctorProfile._id.toString()) {
        return res.status(403).json({ message: 'You can only cancel appointments assigned to you.' });
      }
    }

    if (appointment.status !== 'booked') {
      return res.status(400).json({
        message: `Cannot cancel an appointment with status '${appointment.status}'.`,
      });
    }

    appointment.status = 'cancelled';
    await appointment.save();
    return res.json({ appointment });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Failed to cancel appointment.' });
  }
});

// PATCH /api/appointments/:id/reschedule (Patient only)
router.patch('/:id/reschedule', protect, authorize('patient'), async (req, res) => {
  try {
    const { date, timeSlot } = req.body;
    if (!date || !timeSlot) {
      return res.status(400).json({ message: 'New date and timeSlot are required.' });
    }

    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found.' });
    }

    if (appointment.patientId.toString() !== req.user.id) {
      return res.status(403).json({ message: 'You can only reschedule your own appointments.' });
    }

    if (appointment.status !== 'booked') {
      return res.status(400).json({
        message: `Cannot reschedule an appointment with status '${appointment.status}'.`,
      });
    }

    const validation = await validateDoctorSlot(appointment.doctorId, date, timeSlot);
    if (validation.error) {
      return res.status(validation.error.status).json({ message: validation.error.message });
    }

    appointment.date = date;
    appointment.timeSlot = timeSlot;
    await appointment.save();

    await appointment.populate({
      path: 'doctorId',
      select: 'specialisation userId',
      populate: { path: 'userId', select: 'name email' },
    });

    return res.json({ appointment });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: 'This slot is already booked.' });
    }
    return res.status(500).json({ message: err.message || 'Failed to reschedule appointment.' });
  }
});

// PATCH /api/appointments/:id/complete (Doctor only)
router.patch('/:id/complete', protect, authorize('doctor'), async (req, res) => {
  try {
    const doctorProfile = await DoctorProfile.findOne({ userId: req.user.id });
    if (!doctorProfile) {
      return res.status(404).json({ message: 'Doctor profile not found.' });
    }

    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found.' });
    }

    if (appointment.doctorId.toString() !== doctorProfile._id.toString()) {
      return res.status(403).json({ message: 'You can only complete your own appointments.' });
    }

    if (appointment.status !== 'booked') {
      return res.status(400).json({
        message: `Cannot complete an appointment with status '${appointment.status}'.`,
      });
    }

    appointment.status = 'completed';
    await appointment.save();
    return res.json({ appointment });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Failed to complete appointment.' });
  }
});

module.exports = router;

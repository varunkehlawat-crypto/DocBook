const express = require('express');
const {
  bookAppointment,
  getMyAppointments,
  cancelAppointment,
  rescheduleAppointment,
  updateAppointmentStatus,
} = require('../controllers/appointmentController');
const { protect, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.post('/', authorizeRoles('patient'), bookAppointment);
router.get('/my', authorizeRoles('patient', 'doctor'), getMyAppointments);
router.patch('/:id/cancel', authorizeRoles('patient', 'doctor', 'admin'), cancelAppointment);
router.patch('/:id/reschedule', authorizeRoles('patient'), rescheduleAppointment);
router.patch('/:id/status', authorizeRoles('doctor', 'admin'), updateAppointmentStatus);

module.exports = router;

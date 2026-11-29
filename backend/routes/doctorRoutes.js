const express = require('express');
const {
  listDoctors,
  listSpecialisations,
  getDoctor,
  getAvailableSlots,
  getMyProfile,
  updateMyProfile,
  updateMyAvailability,
  getDashboard,
} = require('../controllers/doctorController');
const { protect, authorizeRoles } = require('../middleware/auth');

const router = express.Router();
const doctorOnly = [protect, authorizeRoles('doctor')];

router.get('/', listDoctors);
router.get('/specialisations', listSpecialisations);

router.get('/me', doctorOnly, getMyProfile);
router.put('/me', doctorOnly, updateMyProfile);
router.put('/me/availability', doctorOnly, updateMyAvailability);
router.get('/me/dashboard', doctorOnly, getDashboard);

router.get('/:id', getDoctor);
router.get('/:id/slots', getAvailableSlots);

module.exports = router;

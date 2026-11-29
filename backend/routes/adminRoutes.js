const express = require('express');
const {
  getOverview,
  listDoctors,
  listPatients,
  listAppointments,
  getMonthlyReport,
} = require('../controllers/adminController');
const { protect, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.use(protect, authorizeRoles('admin'));

router.get('/overview', getOverview);
router.get('/doctors', listDoctors);
router.get('/patients', listPatients);
router.get('/appointments', listAppointments);
router.get('/reports/monthly', getMonthlyReport);

module.exports = router;

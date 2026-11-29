const express = require('express');
const Appointment = require('../models/Appointment');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

function getDefaultMonth() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

// GET /api/admin/monthly-report?month=YYYY-MM (Admin only)
router.get('/monthly-report', protect, authorize('admin'), async (req, res) => {
  try {
    const month = (req.query.month || getDefaultMonth()).trim();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ message: 'Month must be in YYYY-MM format.' });
    }

    const report = await Appointment.aggregate([
      {
        $match: {
          date: { $regex: `^${month}-` },
        },
      },
      {
        $group: {
          _id: '$doctorId',
          totalAppointments: { $sum: 1 },
          completedCount: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
          },
          cancelledCount: {
            $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] },
          },
          bookedCount: {
            $sum: { $cond: [{ $eq: ['$status', 'booked'] }, 1, 0] },
          },
        },
      },
      {
        $lookup: {
          from: 'doctorprofiles',
          localField: '_id',
          foreignField: '_id',
          as: 'doctorProfile',
        },
      },
      { $unwind: '$doctorProfile' },
      {
        $lookup: {
          from: 'users',
          localField: 'doctorProfile.userId',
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
          specialisation: '$doctorProfile.specialisation',
          totalAppointments: 1,
          completedCount: 1,
          cancelledCount: 1,
          bookedCount: 1,
          cancellationRate: {
            $round: [
              {
                $multiply: [
                  { $divide: ['$cancelledCount', '$totalAppointments'] },
                  100,
                ],
              },
              1,
            ],
          },
        },
      },
      { $sort: { totalAppointments: -1, doctorName: 1 } },
    ]);

    const summary = report.reduce(
      (acc, row) => {
        acc.totalAppointments += row.totalAppointments;
        acc.completedCount += row.completedCount;
        acc.cancelledCount += row.cancelledCount;
        acc.bookedCount += row.bookedCount;
        return acc;
      },
      {
        totalAppointments: 0,
        completedCount: 0,
        cancelledCount: 0,
        bookedCount: 0,
      }
    );

    summary.cancellationRate =
      summary.totalAppointments > 0
        ? Number(((summary.cancelledCount / summary.totalAppointments) * 100).toFixed(1))
        : 0;

    return res.json({ month, summary, report });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Failed to generate monthly report.' });
  }
});

module.exports = router;

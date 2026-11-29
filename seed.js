require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const DoctorProfile = require('./models/DoctorProfile');
const Appointment = require('./models/Appointment');

const DAYS_MON_TO_SAT = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function buildSchedule(startTime, endTime, slotDuration) {
  return DAYS_MON_TO_SAT.map((day) => ({
    day,
    startTime,
    endTime,
    slotDuration,
  }));
}

function formatDate(year, monthIndex, day) {
  const dt = new Date(year, monthIndex, day);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Find a date in the current month that is Monday-Saturday (not Sunday)
function getNonSundayDayInCurrentMonth(targetDay, year, monthIndex) {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  let day = Math.max(1, Math.min(targetDay, daysInMonth));
  const dt = new Date(year, monthIndex, day);
  if (dt.getDay() === 0) {
    day = day < daysInMonth ? day + 1 : day - 1;
  }
  return formatDate(year, monthIndex, day);
}

async function seedDatabase() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    await Appointment.init();

    await Promise.all([
      Appointment.deleteMany({}),
      DoctorProfile.deleteMany({}),
      User.deleteMany({}),
    ]);

    const admin = await User.create({
      name: 'Clinic Admin',
      email: 'admin@docbook.com',
      password: '123456',
      role: 'admin',
    });

    const doctorSeedData = [
      {
        name: 'Dr. Aarav Sharma',
        email: 'aarav@docbook.com',
        specialisation: 'Cardiology',
        schedule: buildSchedule('09:00', '16:00', 30),
      },
      {
        name: 'Dr. Priya Nair',
        email: 'priya@docbook.com',
        specialisation: 'Dermatology',
        schedule: buildSchedule('10:00', '17:00', 30),
      },
      {
        name: 'Dr. Rohan Verma',
        email: 'rohan@docbook.com',
        specialisation: 'Orthopedics',
        schedule: buildSchedule('09:00', '15:00', 30),
      },
    ];

    const doctors = [];
    for (const item of doctorSeedData) {
      const user = await User.create({
        name: item.name,
        email: item.email,
        password: '123456',
        role: 'doctor',
      });
      const profile = await DoctorProfile.create({
        userId: user._id,
        specialisation: item.specialisation,
        weeklyAvailability: item.schedule,
      });
      doctors.push(profile);
    }

    const patient1 = await User.create({
      name: 'Varun Patel',
      email: 'varun@docbook.com',
      password: '123456',
      role: 'patient',
    });

    const patient2 = await User.create({
      name: 'Neha Kapoor',
      email: 'neha@docbook.com',
      password: '123456',
      role: 'patient',
    });

    const now = new Date();
    const year = now.getFullYear();
    const monthIndex = now.getMonth();
    const todayDay = now.getDate();

    const dToday = getNonSundayDayInCurrentMonth(todayDay, year, monthIndex);
    const dEarly1 = getNonSundayDayInCurrentMonth(2, year, monthIndex);
    const dEarly2 = getNonSundayDayInCurrentMonth(5, year, monthIndex);
    const dEarly3 = getNonSundayDayInCurrentMonth(9, year, monthIndex);
    const dMid1 = getNonSundayDayInCurrentMonth(14, year, monthIndex);
    const dLate1 = getNonSundayDayInCurrentMonth(22, year, monthIndex);
    const dLate2 = getNonSundayDayInCurrentMonth(27, year, monthIndex);

    const sampleAppointments = [
      {
        patientId: patient1._id,
        doctorId: doctors[0]._id,
        date: dEarly1,
        timeSlot: '09:30',
        status: 'completed',
      },
      {
        patientId: patient2._id,
        doctorId: doctors[0]._id,
        date: dEarly2,
        timeSlot: '11:00',
        status: 'completed',
      },
      {
        patientId: patient1._id,
        doctorId: doctors[0]._id,
        date: dToday,
        timeSlot: '10:30',
        status: 'booked',
      },
      {
        patientId: patient2._id,
        doctorId: doctors[0]._id,
        date: dLate2,
        timeSlot: '14:00',
        status: 'cancelled',
      },
      {
        patientId: patient1._id,
        doctorId: doctors[1]._id,
        date: dEarly3,
        timeSlot: '10:00',
        status: 'completed',
      },
      {
        patientId: patient2._id,
        doctorId: doctors[1]._id,
        date: dToday,
        timeSlot: '11:30',
        status: 'booked',
      },
      {
        patientId: patient1._id,
        doctorId: doctors[1]._id,
        date: dLate1,
        timeSlot: '15:00',
        status: 'cancelled',
      },
      {
        patientId: patient2._id,
        doctorId: doctors[2]._id,
        date: dMid1,
        timeSlot: '09:30',
        status: 'completed',
      },
      {
        patientId: patient1._id,
        doctorId: doctors[2]._id,
        date: dToday,
        timeSlot: '12:00',
        status: 'booked',
      },
      {
        patientId: patient2._id,
        doctorId: doctors[2]._id,
        date: dLate2,
        timeSlot: '13:30',
        status: 'booked',
      },
    ];

    await Appointment.insertMany(sampleAppointments);

    console.log('Database seeded successfully:');
    console.log(`- Admin: ${admin.email} / 123456`);
    console.log('- Doctors: aarav@docbook.com, priya@docbook.com, rohan@docbook.com / 123456');
    console.log('- Patients: varun@docbook.com, neha@docbook.com / 123456');
    console.log(`- Appointments created: ${sampleAppointments.length}`);
    process.exit(0);
  } catch (err) {
    console.error('Seed error:', err);
    process.exit(1);
  }
}

seedDatabase();

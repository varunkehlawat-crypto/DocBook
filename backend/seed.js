require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const User = require('./models/User');
const DoctorProfile = require('./models/DoctorProfile');
const Appointment = require('./models/Appointment');
const {
  WEEKDAYS,
  addDays,
  getTodayDateString,
  getWeekdayFromDate,
  generateTimeSlotsForDay,
} = require('./utils/slots');

const PASSWORD = '123456';

function schedule(days, startTime, endTime, slotDuration, extra = {}) {
  return WEEKDAYS.map((day) => {
    const custom = extra[day];
    return {
      day,
      startTime: custom?.startTime || startTime,
      endTime: custom?.endTime || endTime,
      slotDuration,
      isActive: days.includes(day) || Boolean(custom),
    };
  });
}

const WEEKDAYS_ONLY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const MON_TO_SAT = [...WEEKDAYS_ONLY, 'Saturday'];

const DOCTORS = [
  {
    name: 'Dr. Aarav Sharma',
    email: 'aarav@docbook.com',
    specialisation: 'Cardiology',
    experienceYears: 12,
    consultationFee: 800,
    bio: 'Interventional cardiologist focused on preventive heart care and hypertension.',
    weeklyAvailability: schedule(MON_TO_SAT, '09:00', '16:00', 30, {
      Sunday: { startTime: '10:00', endTime: '14:00' },
    }),
  },
  {
    name: 'Dr. Priya Nair',
    email: 'priya@docbook.com',
    specialisation: 'Dermatology',
    experienceYears: 8,
    consultationFee: 600,
    bio: 'Treats acne, eczema and pigmentation, with a special interest in paediatric skin.',
    weeklyAvailability: schedule(WEEKDAYS_ONLY, '10:00', '17:00', 30),
  },
  {
    name: 'Dr. Rohan Verma',
    email: 'rohan@docbook.com',
    specialisation: 'Orthopedics',
    experienceYears: 15,
    consultationFee: 900,
    bio: 'Sports injuries, joint pain and post-operative rehabilitation.',
    weeklyAvailability: schedule(MON_TO_SAT, '09:00', '15:00', 20),
  },
  {
    name: 'Dr. Meera Iyer',
    email: 'meera@docbook.com',
    specialisation: 'Pediatrics',
    experienceYears: 6,
    consultationFee: 500,
    bio: 'Child health, vaccinations and developmental check-ups.',
    weeklyAvailability: schedule(WEEKDAYS_ONLY, '11:00', '18:00', 30),
  },
];

const PATIENTS = [
  { name: 'Varun Patel', email: 'varun@docbook.com' },
  { name: 'Neha Kapoor', email: 'neha@docbook.com' },
  { name: 'Arjun Mehta', email: 'arjun@docbook.com' },
];

// [doctorIndex, patientIndex, dayOffset, slotIndex, status, reason]
// Offsets are relative to today; non-working days are skipped in the offset's direction.
const APPOINTMENTS = [
  [0, 0, 0, 1, 'booked', 'Follow-up on blood pressure readings'],
  [0, 1, 0, 3, 'booked', 'Chest discomfort after exercise'],
  [0, 2, 0, 5, 'booked', 'Routine ECG review'],
  [0, 0, 1, 2, 'booked', 'Lipid profile discussion'],
  [0, 1, 3, 4, 'booked', 'Palpitations'],
  [0, 2, 7, 6, 'booked', 'Annual heart check-up'],
  [0, 0, -2, 0, 'completed', 'Blood pressure check'],
  [0, 1, -5, 7, 'completed', 'Medication review'],
  [0, 2, -9, 8, 'cancelled', 'Shortness of breath'],
  [0, 0, -12, 9, 'completed', 'Stress test results'],
  [0, 1, -35, 10, 'completed', 'Initial consultation'],
  [0, 2, -40, 11, 'cancelled', 'Initial consultation'],

  [1, 1, 0, 0, 'booked', 'Skin rash on arms'],
  [1, 0, 2, 1, 'booked', 'Acne treatment follow-up'],
  [1, 2, -1, 2, 'completed', 'Mole examination'],
  [1, 0, -4, 3, 'cancelled', 'Dry skin'],
  [1, 1, -8, 4, 'completed', 'Eczema flare-up'],
  [1, 2, -15, 5, 'cancelled', 'Hair fall'],
  [1, 0, -33, 6, 'completed', 'Pigmentation'],

  [2, 2, 1, 0, 'booked', 'Knee pain while running'],
  [2, 1, 5, 1, 'booked', 'Lower back pain'],
  [2, 0, -3, 2, 'completed', 'Sprained ankle review'],
  [2, 1, -6, 3, 'completed', 'Shoulder stiffness'],
  [2, 2, -10, 4, 'completed', 'Physiotherapy plan'],
  [2, 0, -14, 5, 'cancelled', 'Wrist pain'],

  [3, 0, 4, 0, 'booked', 'Vaccination schedule'],
  [3, 1, -2, 1, 'completed', 'Fever and cough'],
  [3, 2, -7, 2, 'cancelled', 'Growth check'],
  [3, 0, -11, 3, 'cancelled', 'Allergy consultation'],
  [3, 1, -20, 4, 'completed', 'Nutrition advice'],
];

function resolveDate(profile, offset) {
  const today = getTodayDateString();
  const worksOn = (date) =>
    generateTimeSlotsForDay(profile.weeklyAvailability, getWeekdayFromDate(date)).length > 0;

  if (offset === 0) return worksOn(today) ? today : null;

  const step = offset > 0 ? 1 : -1;
  let date = addDays(today, offset);
  for (let i = 0; i < 7 && !worksOn(date); i += 1) date = addDays(date, step);
  if (date === today) date = addDays(date, step);
  return worksOn(date) ? date : null;
}

async function seed() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log(`Connected to ${mongoose.connection.name}, clearing old data...`);

  await Promise.all([Appointment.deleteMany({}), DoctorProfile.deleteMany({}), User.deleteMany({})]);
  await Promise.all([User.syncIndexes(), DoctorProfile.syncIndexes(), Appointment.syncIndexes()]);

  await User.create({ name: 'Clinic Admin', email: 'admin@docbook.com', password: PASSWORD, role: 'admin' });

  const doctorProfiles = [];
  for (const { name, email, ...profile } of DOCTORS) {
    const user = await User.create({ name, email, password: PASSWORD, role: 'doctor' });
    doctorProfiles.push(await DoctorProfile.create({ user: user._id, ...profile }));
  }

  const patients = [];
  for (const patient of PATIENTS) {
    patients.push(await User.create({ ...patient, password: PASSWORD, role: 'patient' }));
  }

  const appointments = [];
  for (const [doctorIdx, patientIdx, offset, slotIdx, status, reason] of APPOINTMENTS) {
    const profile = doctorProfiles[doctorIdx];
    const date = resolveDate(profile, offset);
    if (!date) continue;

    const slots = generateTimeSlotsForDay(profile.weeklyAvailability, getWeekdayFromDate(date));
    appointments.push({
      patient: patients[patientIdx]._id,
      doctor: profile._id,
      date,
      timeSlot: slots[slotIdx % slots.length],
      reason,
      status,
      notes: status === 'completed' ? 'Consultation completed, follow-up as advised.' : '',
    });
  }

  await Appointment.insertMany(appointments);

  const count = (status) => appointments.filter((a) => a.status === status).length;
  const today = getTodayDateString();

  console.log('\nDocBook database seeded.');
  console.log(
    `Appointments: ${appointments.length} (booked ${count('booked')}, completed ${count('completed')}, cancelled ${count('cancelled')}, today ${appointments.filter((a) => a.date === today).length})`
  );
  console.log(`\nDemo accounts (password for all: ${PASSWORD})`);
  console.table([
    { role: 'admin', name: 'Clinic Admin', email: 'admin@docbook.com' },
    ...DOCTORS.map((d) => ({ role: 'doctor', name: d.name, email: d.email })),
    ...PATIENTS.map((p) => ({ role: 'patient', name: p.name, email: p.email })),
  ]);
}

seed()
  .catch((err) => {
    console.error('Seeding failed:', err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

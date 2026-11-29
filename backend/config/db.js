const mongoose = require('mongoose');
const User = require('../models/User');
const DoctorProfile = require('../models/DoctorProfile');
const Appointment = require('../models/Appointment');

async function connectDB() {
  const conn = await mongoose.connect(process.env.MONGO_URI);
  // Make sure the indexes in the schemas (including the double-booking guard) exist
  // and stale ones from older versions of the schema are dropped.
  await Promise.all([User.syncIndexes(), DoctorProfile.syncIndexes(), Appointment.syncIndexes()]);
  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
}

module.exports = connectDB;

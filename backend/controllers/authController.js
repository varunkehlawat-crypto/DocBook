const User = require('../models/User');
const DoctorProfile = require('../models/DoctorProfile');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
} = require('../utils/tokens');

const SELF_REGISTER_ROLES = ['patient', 'doctor'];

const toPublicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  createdAt: user.createdAt,
});

async function issueTokens(user) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  await User.updateOne({ _id: user._id }, { refreshToken: hashToken(refreshToken) });
  return { accessToken, refreshToken };
}

// POST /api/auth/register
const register = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    role = 'patient',
    specialisation,
    experienceYears,
    consultationFee,
    bio,
  } = req.body || {};

  if (role === 'admin') {
    throw new HttpError(403, 'Admin accounts cannot be self-registered');
  }

  const errors = {};
  if (!name || !String(name).trim()) errors.name = 'Name is required';
  if (!email || !String(email).trim()) errors.email = 'Email is required';
  if (!password) errors.password = 'Password is required';
  else if (String(password).length < 6) errors.password = 'Password must be at least 6 characters';
  if (!SELF_REGISTER_ROLES.includes(role)) errors.role = 'Role must be patient or doctor';
  if (role === 'doctor' && (!specialisation || !String(specialisation).trim())) {
    errors.specialisation = 'Specialisation is required for doctors';
  }
  if (Object.keys(errors).length) {
    throw new HttpError(400, 'Please fix the highlighted fields', errors);
  }

  const user = await User.create({
    name: String(name).trim(),
    email: String(email).trim(),
    password: String(password),
    role,
  });

  if (role === 'doctor') {
    try {
      await DoctorProfile.create({
        user: user._id,
        specialisation: String(specialisation).trim(),
        experienceYears,
        consultationFee,
        bio,
      });
    } catch (err) {
      await User.deleteOne({ _id: user._id });
      throw err;
    }
  }

  const tokens = await issueTokens(user);
  res.status(201).json({ message: 'Account created', user: toPublicUser(user), ...tokens });
});

// POST /api/auth/login
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    throw new HttpError(400, 'Email and password are required');
  }

  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select(
    '+password'
  );
  if (!user || !(await user.comparePassword(String(password)))) {
    throw new HttpError(401, 'Invalid email or password');
  }

  const tokens = await issueTokens(user);
  res.json({ message: 'Logged in', user: toPublicUser(user), ...tokens });
});

// POST /api/auth/refresh
const refresh = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body || {};
  if (!refreshToken) {
    throw new HttpError(400, 'Refresh token is required');
  }

  const payload = verifyRefreshToken(refreshToken);
  const user = await User.findById(payload.id).select('+refreshToken');
  if (!user || user.refreshToken !== hashToken(refreshToken)) {
    throw new HttpError(401, 'Refresh token has been revoked, please log in again');
  }

  const tokens = await issueTokens(user);
  res.json({ user: toPublicUser(user), ...tokens });
});

// POST /api/auth/logout
const logout = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body || {};
  if (refreshToken) {
    await User.updateOne({ refreshToken: hashToken(refreshToken) }, { refreshToken: null });
  }
  res.json({ message: 'Logged out' });
});

// GET /api/auth/me
const getMe = asyncHandler(async (req, res) => {
  const body = { user: toPublicUser(req.user) };
  if (req.user.role === 'doctor') {
    body.doctorProfile = await DoctorProfile.findOne({ user: req.user._id });
  }
  res.json(body);
});

module.exports = { register, login, refresh, logout, getMe };

const User = require('../models/User');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyAccessToken } = require('../utils/tokens');

const protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    throw new HttpError(401, 'Not authorised, access token missing');
  }

  const payload = verifyAccessToken(header.slice(7).trim());
  const user = await User.findById(payload.id);
  if (!user) {
    throw new HttpError(401, 'The user for this token no longer exists');
  }

  req.user = user;
  next();
});

const authorizeRoles =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new HttpError(403, 'You do not have permission to perform this action'));
    }
    return next();
  };

module.exports = { protect, authorizeRoles };

const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const accessTtl = () => process.env.JWT_ACCESS_EXPIRES_IN || '15m';
const refreshTtl = () => process.env.JWT_REFRESH_EXPIRES_IN || '7d';

function signAccessToken(user) {
  return jwt.sign({ id: String(user._id), role: user.role }, process.env.JWT_ACCESS_SECRET, {
    expiresIn: accessTtl(),
  });
}

function signRefreshToken(user) {
  return jwt.sign({ id: String(user._id) }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: refreshTtl(),
    jwtid: crypto.randomUUID(),
  });
}

const verifyAccessToken = (token) => jwt.verify(token, process.env.JWT_ACCESS_SECRET);
const verifyRefreshToken = (token) => jwt.verify(token, process.env.JWT_REFRESH_SECRET);
const decodeToken = (token) => jwt.decode(token);

// Refresh tokens are stored as a SHA-256 hash so a leaked database row can't be replayed.
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  decodeToken,
  hashToken,
};

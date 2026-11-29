const HttpError = require('../utils/httpError');

function notFound(req, res, next) {
  next(new HttpError(404, `Route ${req.method} ${req.originalUrl} not found`));
}

function duplicateKeyMessage(err) {
  const fields = Object.keys(err.keyPattern || err.keyValue || {});
  if (fields.includes('email')) return 'Email already registered';
  if (fields.includes('timeSlot')) return 'This time slot is already booked';
  if (fields.includes('user')) return 'A doctor profile already exists for this user';
  return 'Duplicate value violates a unique constraint';
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let errors = err.errors && err instanceof HttpError ? err.errors : undefined;

  if (err.name === 'ValidationError') {
    statusCode = 400;
    errors = {};
    for (const [path, detail] of Object.entries(err.errors)) {
      errors[path] = detail.message;
    }
    message = Object.values(errors).join('. ');
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path}: ${JSON.stringify(err.value)}`;
  } else if (err.code === 11000) {
    statusCode = 409;
    message = duplicateKeyMessage(err);
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired';
  } else if (err.name === 'JsonWebTokenError' || err.name === 'NotBeforeError') {
    statusCode = 401;
    message = 'Invalid token';
  } else if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body is not valid JSON';
  }

  if (statusCode >= 500) {
    console.error(err);
    if (process.env.NODE_ENV === 'production') message = 'Internal server error';
  }

  const body = { message };
  if (errors && Object.keys(errors).length) body.errors = errors;
  res.status(statusCode).json(body);
}

module.exports = { notFound, errorHandler };

'use strict';

const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyAccessToken } = require('../utils/tokens');
const { isValidObjectId } = require('../utils/validators');

/** Requires a valid "Authorization: Bearer <token>" header and attaches the user to req.user. */
const protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  if (!header) throw new ApiError(401, 'Please log in to continue.');

  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw new ApiError(401, 'Invalid authorization header.');

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (error) {
    throw new ApiError(401, 'Your session has expired. Please log in again.');
  }
  if (!isValidObjectId(payload.sub)) throw new ApiError(401, 'Your session is invalid. Please log in again.');

  const user = await User.findById(payload.sub);
  if (!user || user.isActive === false) throw new ApiError(401, 'Your account is unavailable. Please log in again.');

  // After a password reset every session that was signed in before it must log in again.
  if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
    throw new ApiError(401, 'Your password was changed. Please log in again.');
  }

  req.user = user;
  next();
});

/** Allows only the listed roles. Always used after protect. */
const authorize = (...roles) => (req, res, next) => {
  if (!req.user) return next(new ApiError(401, 'Please log in to continue.'));
  if (!roles.includes(req.user.role)) return next(new ApiError(403, 'You do not have permission to do that.'));
  return next();
};

module.exports = { protect, authorize };

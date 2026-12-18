'use strict';

const jwt = require('jsonwebtoken');
const { config } = require('../config/env');
const ApiError = require('./ApiError');

const ALGORITHM = 'HS256';

/** Long-lived session token sent as "Authorization: Bearer <token>". */
function signAccessToken(user) {
  return jwt.sign({ use: 'access', role: user.role }, config.jwtSecret, {
    subject: String(user._id),
    expiresIn: config.jwtExpiresIn,
    algorithm: ALGORITHM
  });
}

function verifyAccessToken(token) {
  const payload = jwt.verify(token, config.jwtSecret, { algorithms: [ALGORITHM] });
  if (payload.use !== 'access') throw new Error('Not an access token');
  return payload;
}

/**
 * Short-lived token that ties the "enter your emailed code" step to the step that came before it
 * (correct password, or correct setup key). It can never be used as a login token.
 */
function signChallengeToken({ purpose, email, name, userId }) {
  return jwt.sign({ use: 'otp', purpose, email, name }, config.jwtSecret, {
    subject: userId ? String(userId) : 'setup',
    expiresIn: `${config.otp.ttlMinutes + 5}m`,
    algorithm: ALGORITHM
  });
}

function verifyChallengeToken(token, purpose) {
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: [ALGORITHM] });
    if (payload.use !== 'otp' || payload.purpose !== purpose) throw new Error('Wrong token');
    return payload;
  } catch (error) {
    throw new ApiError(401, 'Your verification session has expired. Please start again.');
  }
}

module.exports = { signAccessToken, verifyAccessToken, signChallengeToken, verifyChallengeToken };

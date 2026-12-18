'use strict';

const crypto = require('crypto');
const { config } = require('../config/env');

/** A uniformly random 6-digit code, e.g. "042917". */
function generateOtpCode() {
  return String(crypto.randomInt(0, 10 ** config.otp.length)).padStart(config.otp.length, '0');
}

/** Keyed hash so a database leak alone does not reveal valid codes. */
function hashOtp(code, email, purpose) {
  return crypto.createHmac('sha256', config.jwtSecret).update(`${purpose}:${email}:${code}`).digest('hex');
}

function safeEqualHex(a, b) {
  const left = Buffer.from(String(a), 'hex');
  const right = Buffer.from(String(b), 'hex');
  return left.length === right.length && left.length > 0 && crypto.timingSafeEqual(left, right);
}

/** Constant-time string comparison (hashes first so different lengths are fine). */
function safeEqualText(a, b) {
  const digest = (value) => crypto.createHash('sha256').update(String(value)).digest();
  return crypto.timingSafeEqual(digest(a), digest(b));
}

module.exports = { generateOtpCode, hashOtp, safeEqualHex, safeEqualText };

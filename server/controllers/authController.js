'use strict';

const bcrypt = require('bcryptjs');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES, OTP_PURPOSES } = require('../config/constants');
const { config } = require('../config/env');
const { signAccessToken, signChallengeToken, verifyChallengeToken } = require('../utils/tokens');
const { issueOtp, verifyOtp } = require('../utils/otpService');
const { validateRegistration, validateLogin, validateOtpSubmission, validateForgotPassword, validatePasswordReset, maskEmail } = require('../utils/validators');

function assertValid({ errors }) {
  if (errors.length) throw new ApiError(400, errors[0], errors);
}

const sessionResponse = (user) => ({ success: true, token: signAccessToken(user), user: user.toJSON() });

/** Response that makes the client show the "enter the code we emailed you" step for a citizen's email address. */
const verificationChallenge = (user) => ({
  success: true,
  requiresEmailVerification: true,
  challengeToken: signChallengeToken({ purpose: OTP_PURPOSES.USER_VERIFY, email: user.email, userId: user._id }),
  email: maskEmail(user.email),
  message: 'We emailed a 6-digit verification code to'
});

// Compared against when the e-mail is unknown, so response time does not reveal which accounts exist.
let decoyHash;
async function burnPasswordCheck(password) {
  if (!decoyHash) decoyHash = await bcrypt.hash('decoy-password-for-timing', config.bcryptRounds);
  await bcrypt.compare(password, decoyHash);
}

/**
 * POST /api/auth/register - public sign-up. Always creates a citizen.
 * When e-mail verification is on, the account stays unverified (and cannot log in) until the emailed code is entered.
 */
const register = asyncHandler(async (req, res) => {
  const result = validateRegistration(req.body);
  assertValid(result);
  const { name, email, password } = result.value;

  const existing = await User.findOne({ email });
  if (existing) {
    // An account that never confirmed its address belongs to nobody yet, so the real owner may start over.
    // (Otherwise anyone could block an address by registering it first.) The resend cooldown still applies.
    const canRestart = config.userOtpRequired && existing.isEmailUnverified() && existing.isActive !== false;
    if (!canRestart) throw new ApiError(409, 'An account with this email already exists.');
    await issueOtp({ purpose: OTP_PURPOSES.USER_VERIFY, email: existing.email, userId: existing._id, enforceCooldown: true });
    existing.name = name;
    existing.password = password;
    await existing.save();
    return res.status(201).json(verificationChallenge(existing));
  }

  const user = await User.create({
    name, email, password, role: ROLES.CITIZEN,
    ...(config.userOtpRequired ? { emailVerified: false } : {})
  });

  if (config.userOtpRequired) {
    await issueOtp({ purpose: OTP_PURPOSES.USER_VERIFY, email: user.email, userId: user._id });
    return res.status(201).json(verificationChallenge(user));
  }

  user.lastLoginAt = new Date();
  await user.save();
  res.status(201).json(sessionResponse(user));
});

/**
 * POST /api/auth/login
 * Citizens and staff receive a token immediately. Administrators must also enter an emailed code.
 */
const login = asyncHandler(async (req, res) => {
  const result = validateLogin(req.body);
  assertValid(result);
  const { email, password } = result.value;

  const user = await User.findOne({ email }).select('+password +failedLoginAttempts +lockUntil');
  if (!user) {
    await burnPasswordCheck(password);
    throw new ApiError(401, 'Email or password is incorrect.');
  }
  if (user.isLocked()) {
    throw new ApiError(429, `Too many failed attempts. Try again in ${user.minutesUntilUnlock()} minute(s).`);
  }
  if (!(await user.comparePassword(password))) {
    await user.registerFailedLogin();
    throw new ApiError(401, 'Email or password is incorrect.');
  }
  if (user.isActive === false) throw new ApiError(403, 'This account has been deactivated. Please contact the administrator.');

  await user.resetLoginFailures();

  if (config.userOtpRequired && user.isEmailUnverified()) {
    try {
      await issueOtp({ purpose: OTP_PURPOSES.USER_VERIFY, email: user.email, userId: user._id, enforceCooldown: true });
    } catch (error) {
      // A code was emailed less than a minute ago and is still valid, so just ask for it.
      if (error.statusCode !== 429) throw error;
    }
    return res.json(verificationChallenge(user));
  }

  if (user.role === ROLES.ADMIN && config.adminOtpRequired) {
    await issueOtp({ purpose: OTP_PURPOSES.ADMIN_LOGIN, email: user.email, userId: user._id });
    return res.json({
      success: true,
      requiresOtp: true,
      challengeToken: signChallengeToken({ purpose: OTP_PURPOSES.ADMIN_LOGIN, email: user.email, userId: user._id }),
      email: maskEmail(user.email),
      message: 'We emailed a 6-digit verification code to your administrator address.'
    });
  }

  user.lastLoginAt = new Date();
  await user.save();
  return res.json(sessionResponse(user));
});

/** POST /api/auth/admin/verify-otp - second step of administrator login. */
const verifyAdminOtp = asyncHandler(async (req, res) => {
  const result = validateOtpSubmission(req.body);
  assertValid(result);
  const { challengeToken, code } = result.value;

  const payload = verifyChallengeToken(challengeToken, OTP_PURPOSES.ADMIN_LOGIN);
  await verifyOtp({ purpose: OTP_PURPOSES.ADMIN_LOGIN, email: payload.email, code });

  const user = await User.findById(payload.sub);
  if (!user || user.role !== ROLES.ADMIN || user.isActive === false) throw new ApiError(401, 'This administrator account is unavailable.');

  user.lastLoginAt = new Date();
  await user.save();
  res.json(sessionResponse(user));
});

/** POST /api/auth/admin/resend-otp - sends a fresh code (60 second cooldown). */
const resendAdminOtp = asyncHandler(async (req, res) => {
  const challengeToken = String((req.body && req.body.challengeToken) || '');
  const payload = verifyChallengeToken(challengeToken, OTP_PURPOSES.ADMIN_LOGIN);
  const user = await User.findById(payload.sub);
  if (!user || user.role !== ROLES.ADMIN || user.isActive === false) throw new ApiError(401, 'This administrator account is unavailable.');

  await issueOtp({ purpose: OTP_PURPOSES.ADMIN_LOGIN, email: user.email, userId: user._id, enforceCooldown: true });
  res.json({ success: true, message: 'A new verification code has been sent.' });
});

/** POST /api/auth/verify-email - confirms a citizen's address with the emailed code and signs them in. */
const verifyEmail = asyncHandler(async (req, res) => {
  const result = validateOtpSubmission(req.body);
  assertValid(result);
  const { challengeToken, code } = result.value;

  const payload = verifyChallengeToken(challengeToken, OTP_PURPOSES.USER_VERIFY);
  await verifyOtp({ purpose: OTP_PURPOSES.USER_VERIFY, email: payload.email, code });

  const user = await User.findById(payload.sub);
  if (!user || user.email !== payload.email || user.isActive === false) throw new ApiError(401, 'This account is unavailable.');

  user.emailVerified = true;
  user.emailVerifiedAt = new Date();
  user.lastLoginAt = new Date();
  await user.save();
  res.json(sessionResponse(user));
});

/** POST /api/auth/resend-verification - sends a fresh code to an unverified citizen (60 second cooldown). */
const resendVerification = asyncHandler(async (req, res) => {
  const challengeToken = String((req.body && req.body.challengeToken) || '');
  const payload = verifyChallengeToken(challengeToken, OTP_PURPOSES.USER_VERIFY);
  const user = await User.findById(payload.sub);
  if (!user || user.isActive === false) throw new ApiError(401, 'This account is unavailable.');
  if (!user.isEmailUnverified()) throw new ApiError(400, 'This email address is already verified. Please login.');

  await issueOtp({ purpose: OTP_PURPOSES.USER_VERIFY, email: user.email, userId: user._id, enforceCooldown: true });
  res.json({ success: true, message: 'A new verification code has been sent.' });
});

/**
 * POST /api/auth/forgot-password - emails a 6-digit reset code to the account's own address.
 * The answer is the same whether or not an account exists, so the form cannot be used to find out who is registered.
 */
const forgotPassword = asyncHandler(async (req, res) => {
  const result = validateForgotPassword(req.body);
  assertValid(result);
  const { email } = result.value;

  const user = await User.findOne({ email });
  if (user && user.isActive !== false) {
    try {
      await issueOtp({ purpose: OTP_PURPOSES.PASSWORD_RESET, email: user.email, userId: user._id, enforceCooldown: true });
    } catch (error) {
      // A code was emailed less than a minute ago and is still valid; answer exactly as if one was just sent.
      if (error.statusCode !== 429) throw error;
    }
  }

  res.json({
    success: true,
    // Deliberately identical for known and unknown addresses (no user id inside).
    challengeToken: signChallengeToken({ purpose: OTP_PURPOSES.PASSWORD_RESET, email }),
    email: maskEmail(email),
    message: 'If an account exists for this email, we sent a 6-digit password reset code to'
  });
});

/** POST /api/auth/reset-password - checks the emailed code and sets the new password. */
const resetPassword = asyncHandler(async (req, res) => {
  const result = validatePasswordReset(req.body);
  assertValid(result);
  const { challengeToken, code, password } = result.value;

  const payload = verifyChallengeToken(challengeToken, OTP_PURPOSES.PASSWORD_RESET);
  await verifyOtp({ purpose: OTP_PURPOSES.PASSWORD_RESET, email: payload.email, code });

  const user = await User.findOne({ email: payload.email }).select('+password +failedLoginAttempts +lockUntil');
  if (!user || user.isActive === false) throw new ApiError(401, 'This account is unavailable.');

  user.password = password;
  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  // The person just proved they can read mail sent to this address.
  if (user.isEmailUnverified()) {
    user.emailVerified = true;
    user.emailVerifiedAt = new Date();
  }
  await user.save();
  res.json({ success: true, message: 'Your password has been changed. Please login with your new password.' });
});

/** GET /api/auth/me - the signed-in user (used to restore a session after a page reload). */
const me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user.toJSON() });
});

module.exports = { register, login, verifyAdminOtp, resendAdminOtp, verifyEmail, resendVerification, forgotPassword, resetPassword, me };

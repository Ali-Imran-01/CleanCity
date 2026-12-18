'use strict';

const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES, ROLE_LIST, OTP_PURPOSES } = require('../config/constants');
const { config } = require('../config/env');
const { signAccessToken, signChallengeToken, verifyChallengeToken } = require('../utils/tokens');
const { issueOtp, verifyOtp } = require('../utils/otpService');
const { safeEqualText } = require('../utils/otp');
const {
  validateSetupRequest, validateSetupVerify, validateRegistration, validateActiveToggle,
  isValidObjectId, escapeRegex, parsePagination, paginationMeta, maskEmail
} = require('../utils/validators');

function assertValid({ errors }) {
  if (errors.length) throw new ApiError(400, errors[0], errors);
}

/* ---------------- First-time administrator setup (public, only while no admin exists) ---------------- */

/** GET /api/admin/setup/status */
const setupStatus = asyncHandler(async (req, res) => {
  const adminExists = Boolean(await User.exists({ role: ROLES.ADMIN }));
  res.json({
    success: true,
    needsSetup: !adminExists,
    setupConfigured: Boolean(config.adminSetupKey),
    otpRequired: config.adminOtpRequired
  });
});

/**
 * POST /api/admin/setup/request
 * Step 1: proves the person controls the server (ADMIN_SETUP_KEY) and emails a code to the new admin address.
 */
const requestSetup = asyncHandler(async (req, res) => {
  if (await User.exists({ role: ROLES.ADMIN })) throw new ApiError(409, 'An administrator already exists. Please log in instead.');
  if (!config.adminSetupKey) throw new ApiError(503, 'Administrator setup is disabled. Set ADMIN_SETUP_KEY in the .env file and restart the server.');

  const result = validateSetupRequest(req.body);
  assertValid(result);
  const { setupKey, name, email } = result.value;

  if (!safeEqualText(setupKey, config.adminSetupKey)) throw new ApiError(403, 'The setup key is incorrect.');
  if (await User.exists({ email })) throw new ApiError(409, 'An account with this email already exists. Use a different administrator email.');

  if (config.adminOtpRequired) await issueOtp({ purpose: OTP_PURPOSES.ADMIN_SETUP, email, enforceCooldown: true });
  res.json({
    success: true,
    otpRequired: config.adminOtpRequired,
    challengeToken: signChallengeToken({ purpose: OTP_PURPOSES.ADMIN_SETUP, email, name }),
    email: maskEmail(email),
    message: config.adminOtpRequired
      ? 'We emailed a 6-digit verification code to the administrator address.'
      : 'Setup key accepted. Choose a password to create the administrator account.'
  });
});

/**
 * POST /api/admin/setup/verify
 * Step 2: the emailed code plus the chosen password creates the one administrator account.
 */
const verifySetup = asyncHandler(async (req, res) => {
  if (await User.exists({ role: ROLES.ADMIN })) throw new ApiError(409, 'An administrator already exists. Please log in instead.');

  const result = validateSetupVerify(req.body, config.adminOtpRequired);
  assertValid(result);
  const { challengeToken, code, password } = result.value;

  const payload = verifyChallengeToken(challengeToken, OTP_PURPOSES.ADMIN_SETUP);
  if (config.adminOtpRequired) await verifyOtp({ purpose: OTP_PURPOSES.ADMIN_SETUP, email: payload.email, code });

  const admin = await User.create({ name: payload.name, email: payload.email, password, role: ROLES.ADMIN });
  admin.lastLoginAt = new Date();
  await admin.save();
  res.status(201).json({ success: true, token: signAccessToken(admin), user: admin.toJSON() });
});

/* ---------------- User management (administrator only) ---------------- */

/** GET /api/admin/users?role=&q=&page=&limit= */
const listUsers = asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query, { defaultLimit: 10, maxLimit: 50 });
  const filter = {};
  const role = String(req.query.role || '');
  if (ROLE_LIST.includes(role)) filter.role = role;
  const q = String(req.query.q || '').trim().slice(0, 80);
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: pattern }, { email: pattern }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(paging.skip).limit(paging.limit),
    User.countDocuments(filter)
  ]);
  res.json({ success: true, users: users.map((user) => user.toJSON()), pagination: paginationMeta(paging, total) });
});

/** GET /api/admin/staff - active staff members for the "assign complaint" drop-down. */
const listStaff = asyncHandler(async (req, res) => {
  const staff = await User.find({ role: ROLES.STAFF, isActive: { $ne: false } }).sort({ name: 1 });
  res.json({ success: true, staff: staff.map((member) => ({ id: String(member._id), name: member.name, email: member.email })) });
});

/** POST /api/admin/staff - creates a staff account. */
const createStaff = asyncHandler(async (req, res) => {
  const result = validateRegistration(req.body);
  assertValid(result);
  const { name, email, password } = result.value;
  if (await User.exists({ email })) throw new ApiError(409, 'An account with this email already exists.');

  const staff = await User.create({ name, email, password, role: ROLES.STAFF });
  res.status(201).json({ success: true, message: 'Staff account created.', user: staff.toJSON() });
});

/** PATCH /api/admin/users/:id/active - activate or deactivate a citizen or staff account. */
const setUserActive = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid user identifier.');
  const result = validateActiveToggle(req.body);
  assertValid(result);

  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found.');
  if (user.role === ROLES.ADMIN) throw new ApiError(400, 'Administrator accounts cannot be deactivated here.');

  user.isActive = result.value.isActive;
  await user.save();
  res.json({
    success: true,
    message: user.isActive ? 'Account activated.' : 'Account deactivated.',
    user: user.toJSON()
  });
});

module.exports = { setupStatus, requestSetup, verifySetup, listUsers, listStaff, createStaff, setUserActive };

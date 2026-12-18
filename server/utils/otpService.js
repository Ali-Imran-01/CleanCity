'use strict';

const Otp = require('../models/Otp');
const { config } = require('../config/env');
const ApiError = require('./ApiError');
const { generateOtpCode, hashOtp, safeEqualHex } = require('./otp');
const { sendEmail } = require('./sendEmail');
const { OTP_PURPOSES } = require('../config/constants');

const PURPOSE_TEXT = {
  [OTP_PURPOSES.ADMIN_LOGIN]: 'administrator sign-in',
  [OTP_PURPOSES.ADMIN_SETUP]: 'administrator account setup',
  [OTP_PURPOSES.USER_VERIFY]: 'email verification',
  [OTP_PURPOSES.PASSWORD_RESET]: 'password reset'
};

/**
 * Creates (or replaces) the single active code for this purpose + email and emails it.
 * Set enforceCooldown to reject rapid repeat requests (used by "resend code").
 */
async function issueOtp({ purpose, email, userId, enforceCooldown = false }) {
  if (enforceCooldown) {
    const existing = await Otp.findOne({ purpose, email });
    if (existing) {
      const waitMs = config.otp.resendCooldownSeconds * 1000 - (Date.now() - existing.lastSentAt.getTime());
      if (waitMs > 0) throw new ApiError(429, `Please wait ${Math.ceil(waitMs / 1000)} seconds before requesting another code.`);
    }
  }

  const code = generateOtpCode();
  const update = {
    codeHash: hashOtp(code, email, purpose),
    attempts: 0,
    expiresAt: new Date(Date.now() + config.otp.ttlMinutes * 60 * 1000),
    lastSentAt: new Date()
  };
  if (userId) update.user = userId;
  await Otp.findOneAndUpdate({ purpose, email }, { $set: update }, { upsert: true, new: true, setDefaultsOnInsert: true });

  const minutes = config.otp.ttlMinutes;
  const footers = {
    [OTP_PURPOSES.USER_VERIFY]: 'If you did not create a CleanCity account, you can safely ignore this email.',
    [OTP_PURPOSES.PASSWORD_RESET]: 'If you did not ask to reset your password, ignore this email: your password stays the same.'
  };
  const footer = footers[purpose] || 'If you did not request it, ignore this email and consider changing your password.';
  const subject = purpose === OTP_PURPOSES.PASSWORD_RESET
    ? `Your CleanCity password reset code: ${code}`
    : `Your CleanCity verification code: ${code}`;
  try {
    await sendEmail({
      to: email,
      subject,
      text: `Your CleanCity ${PURPOSE_TEXT[purpose]} code is ${code}.\nIt expires in ${minutes} minutes. ${footer}`,
      html: `<p>Your CleanCity ${PURPOSE_TEXT[purpose]} code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p><p>It expires in ${minutes} minutes. ${footer}</p>`
    });
  } catch (error) {
    // Nothing was delivered, so do not let the unused code block an immediate retry (resend cooldown).
    await Otp.deleteOne({ purpose, email }).catch(() => {});
    throw error;
  }
}

/**
 * Checks a code. Each check atomically uses up one attempt BEFORE comparing, so parallel guesses
 * cannot exceed the attempt limit. Resolves on success (the code is then deleted) or throws ApiError.
 */
async function verifyOtp({ purpose, email, code }) {
  const otp = await Otp.findOneAndUpdate(
    { purpose, email, expiresAt: { $gt: new Date() }, attempts: { $lt: config.otp.maxAttempts } },
    { $inc: { attempts: 1 } },
    { new: true }
  ).select('+codeHash');

  if (!otp) throw new ApiError(401, 'This code has expired or was entered incorrectly too many times. Please start again.');

  if (!safeEqualHex(otp.codeHash, hashOtp(code, email, purpose))) {
    const remaining = config.otp.maxAttempts - otp.attempts;
    throw new ApiError(401, remaining > 0
      ? `Incorrect code. ${remaining} attempt${remaining === 1 ? '' : 's'} left.`
      : 'Incorrect code. No attempts are left, so please start again.');
  }
  await Otp.deleteOne({ _id: otp._id });
}

module.exports = { issueOtp, verifyOtp };

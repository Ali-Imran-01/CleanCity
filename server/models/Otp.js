'use strict';

const mongoose = require('mongoose');
const { OTP_PURPOSES } = require('../config/constants');

/** One active emailed code per (purpose, email). MongoDB deletes expired rows automatically (TTL index). */
const otpSchema = new mongoose.Schema({
  purpose: { type: String, enum: Object.values(OTP_PURPOSES), required: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  codeHash: { type: String, required: true, select: false },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
  lastSentAt: { type: Date, default: Date.now }
}, { timestamps: true });

otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
otpSchema.index({ purpose: 1, email: 1 }, { unique: true });

module.exports = mongoose.models.Otp || mongoose.model('Otp', otpSchema);

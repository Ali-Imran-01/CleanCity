'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { config } = require('../config/env');
const { ROLES, ROLE_LIST } = require('../config/constants');

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;

const userSchema = new mongoose.Schema({
  name: { type: String, required: [true, 'Name is required.'], trim: true, minlength: 2, maxlength: 80 },
  email: { type: String, required: [true, 'Email is required.'], unique: true, lowercase: true, trim: true, maxlength: 254 },
  password: { type: String, required: [true, 'Password is required.'], select: false },
  role: { type: String, enum: ROLE_LIST, default: ROLES.CITIZEN },
  isActive: { type: Boolean, default: true },
  // Only ever set to false for a citizen who registered but has not entered the emailed code yet.
  // Left undefined for admin / staff / older accounts, which count as verified.
  emailVerified: { type: Boolean },
  emailVerifiedAt: { type: Date },
  // Set whenever an existing account's password changes; access tokens issued before it stop working.
  passwordChangedAt: { type: Date },
  failedLoginAttempts: { type: Number, default: 0, select: false },
  lockUntil: { type: Date, select: false },
  lastLoginAt: { type: Date }
}, {
  timestamps: true,
  toJSON: {
    versionKey: false,
    transform(doc, ret) {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.password;
      delete ret.failedLoginAttempts;
      delete ret.lockUntil;
      delete ret.passwordChangedAt;
      return ret;
    }
  }
});

// Passwords are hashed in exactly one place: whenever the password field changes.
userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, config.bcryptRounds);
  if (!this.isNew) this.passwordChangedAt = new Date();
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.isEmailUnverified = function isEmailUnverified() {
  return this.emailVerified === false;
};

userSchema.methods.isLocked = function isLocked() {
  return Boolean(this.lockUntil && this.lockUntil.getTime() > Date.now());
};

userSchema.methods.minutesUntilUnlock = function minutesUntilUnlock() {
  return Math.max(1, Math.ceil((this.lockUntil.getTime() - Date.now()) / 60000));
};

userSchema.methods.registerFailedLogin = function registerFailedLogin() {
  this.failedLoginAttempts = (this.failedLoginAttempts || 0) + 1;
  if (this.failedLoginAttempts >= MAX_FAILED_LOGINS) {
    this.lockUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
    this.failedLoginAttempts = 0;
  }
  return this.save();
};

userSchema.methods.resetLoginFailures = function resetLoginFailures() {
  if (!this.failedLoginAttempts && !this.lockUntil) return Promise.resolve(this);
  this.failedLoginAttempts = 0;
  this.lockUntil = undefined;
  return this.save();
};

userSchema.index({ role: 1, createdAt: -1 });

module.exports = mongoose.models.User || mongoose.model('User', userSchema);

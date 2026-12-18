'use strict';

const rateLimit = require('express-rate-limit');
const { config } = require('../config/env');

const make = ({ windowMinutes, limit, message }) => rateLimit({
  windowMs: windowMinutes * 60 * 1000,
  limit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => config.isTest,
  handler: (req, res) => res.status(429).json({ success: false, message })
});

/** Generous limit for the whole API. */
const apiLimiter = make({ windowMinutes: 15, limit: 600, message: 'Too many requests. Please slow down and try again shortly.' });

/** Login, register, OTP and admin-setup endpoints: protects passwords, OTP codes and the setup key. */
const authLimiter = make({ windowMinutes: 15, limit: 30, message: 'Too many attempts. Please wait a few minutes and try again.' });

/** Stops complaint spam. */
const complaintLimiter = make({ windowMinutes: 60, limit: 20, message: 'You have submitted many complaints recently. Please try again later.' });

module.exports = { apiLimiter, authLimiter, complaintLimiter };

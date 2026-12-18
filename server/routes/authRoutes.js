'use strict';

const express = require('express');
const { register, login, verifyAdminOtp, resendAdminOtp, verifyEmail, resendVerification, forgotPassword, resetPassword, me } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiters');

const router = express.Router();

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/admin/verify-otp', authLimiter, verifyAdminOtp);
router.post('/admin/resend-otp', authLimiter, resendAdminOtp);
router.post('/verify-email', authLimiter, verifyEmail);
router.post('/resend-verification', authLimiter, resendVerification);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);
router.get('/me', protect, me);

module.exports = router;

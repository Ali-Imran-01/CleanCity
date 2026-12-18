'use strict';

const express = require('express');
const {
  getStats, getMapComplaints, trackComplaint, createComplaint, getMyComplaints, submitFeedback
} = require('../controllers/complaintController');
const { protect } = require('../middleware/auth');
const { complaintLimiter } = require('../middleware/rateLimiters');
const { parseComplaintImage, verifyUploadedImage } = require('../middleware/upload');

const router = express.Router();

// Public
router.get('/stats', getStats);
router.get('/map', getMapComplaints);
router.get('/track/:trackingId', trackComplaint);

// Signed-in users (login is checked BEFORE a file is accepted)
router.post('/', protect, complaintLimiter, parseComplaintImage, verifyUploadedImage, createComplaint);
router.get('/mine', protect, getMyComplaints);
router.post('/:id/feedback', protect, submitFeedback);

module.exports = router;

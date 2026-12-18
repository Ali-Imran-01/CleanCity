'use strict';

const express = require('express');
const mongoose = require('mongoose');
const authRoutes = require('./authRoutes');
const complaintRoutes = require('./complaintRoutes');
const adminRoutes = require('./adminRoutes');
const { getMeta } = require('../controllers/complaintController');

const router = express.Router();

router.get('/health', (req, res) => {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  res.json({ success: true, status: 'ok', database: states[mongoose.connection.readyState] || 'unknown', uptime: Math.round(process.uptime()) });
});
router.get('/meta', getMeta);

router.use('/auth', authRoutes);
router.use('/complaints', complaintRoutes);
router.use('/admin', adminRoutes);

module.exports = router;

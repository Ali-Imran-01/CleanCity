'use strict';

const express = require('express');
const {
  setupStatus, requestSetup, verifySetup, listUsers, listStaff, createStaff, setUserActive
} = require('../controllers/adminController');
const {
  listManagedComplaints, updateComplaintStatus, assignComplaint, deleteComplaint
} = require('../controllers/complaintController');
const { protect, authorize } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiters');
const { ROLES } = require('../config/constants');

const router = express.Router();

// First-time administrator setup (public, but only works while no administrator exists)
router.get('/setup/status', setupStatus);
router.post('/setup/request', authLimiter, requestSetup);
router.post('/setup/verify', authLimiter, verifySetup);

// Everything below needs a signed-in staff member or administrator
router.use(protect);

router.get('/complaints', authorize(ROLES.STAFF, ROLES.ADMIN), listManagedComplaints);
router.patch('/complaints/:id/status', authorize(ROLES.STAFF, ROLES.ADMIN), updateComplaintStatus);

// Administrator only
router.patch('/complaints/:id/assign', authorize(ROLES.ADMIN), assignComplaint);
router.delete('/complaints/:id', authorize(ROLES.ADMIN), deleteComplaint);
router.get('/staff', authorize(ROLES.ADMIN), listStaff);
router.post('/staff', authorize(ROLES.ADMIN), createStaff);
router.get('/users', authorize(ROLES.ADMIN), listUsers);
router.patch('/users/:id/active', authorize(ROLES.ADMIN), setUserActive);

module.exports = router;

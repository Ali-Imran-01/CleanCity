'use strict';

const Complaint = require('../models/Complaint');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const locations = require('../config/locations');
const { config } = require('../config/env');
const {
  ROLES, CATEGORIES, STATUSES, STATUS_COLORS, CLOSED_STATUSES, OPEN_ASSIGNABLE_STATUSES,
  STAFF_ALLOWED_STATUSES, ADMIN_SETTABLE_STATUSES
} = require('../config/constants');
const { generateTrackingId } = require('../utils/trackingId');
const { deleteUploadedImage } = require('../utils/fileCleanup');
const {
  validateComplaint, validateStatusUpdate, validateFeedback, validateAssignment,
  isValidObjectId, isValidTrackingId, escapeRegex, parsePagination, paginationMeta
} = require('../utils/validators');

function assertValid({ errors }) {
  if (errors.length) throw new ApiError(400, errors[0], errors);
}

function assertObjectId(id) {
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid complaint identifier.');
}

const POPULATE_PEOPLE = [
  { path: 'submittedBy', select: 'name email' },
  { path: 'assignedTo', select: 'name email' }
];

/* ---------------- Public ---------------- */

/** GET /api/meta - lists, colours and limits the React app needs. */
const getMeta = (req, res) => {
  res.json({
    success: true,
    categories: CATEGORIES,
    statuses: STATUSES,
    statusColors: STATUS_COLORS,
    locations,
    imageMaxMB: Math.round(config.maxImageBytes / 1024 / 1024),
    mapBounds: config.mapBounds
  });
};

/** GET /api/complaints/stats */
const getStats = asyncHandler(async (req, res) => {
  const rows = await Complaint.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
  const byStatus = Object.fromEntries(STATUSES.map((status) => [status, 0]));
  rows.forEach((row) => { byStatus[row._id] = row.count; });
  const total = Object.values(byStatus).reduce((sum, count) => sum + count, 0);
  res.json({
    success: true,
    stats: { total, resolved: byStatus.Resolved, inProgress: byStatus['In Progress'], rejected: byStatus.Rejected, byStatus }
  });
});

/** GET /api/complaints/map?status= - pinned complaints only; contains no personal data. */
const getMapComplaints = asyncHandler(async (req, res) => {
  const filter = { lat: { $ne: null }, lng: { $ne: null } };
  const status = String(req.query.status || '');
  if (STATUSES.includes(status)) filter.status = status;

  const complaints = await Complaint.find(filter)
    .select('trackingId category status city area lat lng')
    .sort({ createdAt: -1 })
    .limit(2000);
  res.json({
    success: true,
    complaints: complaints.map((item) => ({
      id: String(item._id), trackingId: item.trackingId, category: item.category, status: item.status,
      city: item.city, area: item.area, lat: item.lat, lng: item.lng
    }))
  });
});

/** GET /api/complaints/track/:trackingId - public progress view (no photo, no personal data). */
const trackComplaint = asyncHandler(async (req, res) => {
  const trackingId = String(req.params.trackingId || '').trim().toUpperCase();
  const complaint = isValidTrackingId(trackingId) ? await Complaint.findOne({ trackingId }) : null;
  if (!complaint) throw new ApiError(404, 'No complaint was found with this tracking ID.');

  res.json({
    success: true,
    complaint: {
      trackingId: complaint.trackingId, title: complaint.title, category: complaint.category, status: complaint.status,
      province: complaint.province, city: complaint.city, area: complaint.area, staffNote: complaint.staffNote,
      createdAt: complaint.createdAt, updatedAt: complaint.updatedAt, resolvedAt: complaint.resolvedAt,
      history: complaint.history.map((entry) => ({ status: entry.status, note: entry.note, at: entry.at }))
    }
  });
});

/* ---------------- Signed-in users ---------------- */

/** POST /api/complaints (multipart/form-data, optional "image") */
const createComplaint = asyncHandler(async (req, res) => {
  const result = validateComplaint(req.body, { categories: CATEGORIES, locations, bounds: config.mapBounds });
  assertValid(result);

  const data = {
    ...result.value,
    submittedBy: req.user._id,
    history: [{ status: 'Submitted', note: 'Complaint submitted', by: req.user.name }]
  };
  if (req.file) data.imageUrl = `/uploads/${req.file.filename}`;

  let complaint;
  for (let attempt = 0; attempt < 5 && !complaint; attempt += 1) {
    try {
      complaint = await Complaint.create({ ...data, trackingId: generateTrackingId() });
    } catch (error) {
      const duplicateTrackingId = error.code === 11000 && error.keyPattern && error.keyPattern.trackingId;
      if (!duplicateTrackingId || attempt === 4) throw error;
    }
  }
  res.status(201).json({ success: true, message: 'Your complaint has been submitted.', complaint: complaint.toJSON() });
});

/** GET /api/complaints/mine?status=&page=&limit= */
const getMyComplaints = asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query, { defaultLimit: 6, maxLimit: 30 });
  const filter = { submittedBy: req.user._id };
  const status = String(req.query.status || '');
  if (STATUSES.includes(status)) filter.status = status;

  const [complaints, total] = await Promise.all([
    Complaint.find(filter).sort({ createdAt: -1 }).skip(paging.skip).limit(paging.limit),
    Complaint.countDocuments(filter)
  ]);
  res.json({ success: true, complaints: complaints.map((item) => item.toJSON()), pagination: paginationMeta(paging, total) });
});

/** POST /api/complaints/:id/feedback - the owner rates a resolved complaint once. */
const submitFeedback = asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const result = validateFeedback(req.body);
  assertValid(result);

  const complaint = await Complaint.findOne({ _id: req.params.id, submittedBy: req.user._id, status: 'Resolved' });
  if (!complaint) throw new ApiError(404, 'Only your own resolved complaints can be rated.');
  if (complaint.feedback && complaint.feedback.rating) throw new ApiError(409, 'Feedback has already been submitted for this complaint.');

  complaint.feedback = { rating: result.value.rating, comment: result.value.comment };
  await complaint.save();
  res.json({ success: true, message: 'Thank you for your feedback.', complaint: complaint.toJSON() });
});

/* ---------------- Staff and administrator ---------------- */

/** GET /api/admin/complaints?status=&category=&q=&page=&limit= (staff only see complaints assigned to them) */
const listManagedComplaints = asyncHandler(async (req, res) => {
  const paging = parsePagination(req.query, { defaultLimit: 8, maxLimit: 50 });
  const filter = {};
  if (req.user.role === ROLES.STAFF) filter.assignedTo = req.user._id;

  const status = String(req.query.status || '');
  if (STATUSES.includes(status)) filter.status = status;
  const category = String(req.query.category || '');
  if (CATEGORIES.includes(category)) filter.category = category;
  const q = String(req.query.q || '').trim().slice(0, 80);
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ trackingId: pattern }, { title: pattern }, { area: pattern }, { city: pattern }];
  }

  const [complaints, total] = await Promise.all([
    Complaint.find(filter).sort({ createdAt: -1 }).skip(paging.skip).limit(paging.limit).populate(POPULATE_PEOPLE),
    Complaint.countDocuments(filter)
  ]);
  res.json({ success: true, complaints: complaints.map((item) => item.toJSON()), pagination: paginationMeta(paging, total) });
});

/** PATCH /api/admin/complaints/:id/status  body: { status, note } */
const updateComplaintStatus = asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const isStaff = req.user.role === ROLES.STAFF;
  const result = validateStatusUpdate(req.body, STATUSES);
  assertValid(result);
  const { status, note } = result.value;

  if (isStaff && !STAFF_ALLOWED_STATUSES.includes(status)) {
    throw new ApiError(403, 'Staff can only mark a complaint as In Progress or Resolved.');
  }
  if (!isStaff && !ADMIN_SETTABLE_STATUSES.includes(status)) {
    throw new ApiError(400, 'Use the "Assign staff" action to assign a complaint.');
  }

  const complaint = await Complaint.findById(req.params.id);
  if (!complaint) throw new ApiError(404, 'Complaint not found.');
  if (isStaff && !(complaint.assignedTo && complaint.assignedTo.equals(req.user._id))) {
    throw new ApiError(403, 'This complaint is not assigned to you.');
  }

  complaint.status = status;
  complaint.staffNote = note;
  complaint.resolvedAt = status === 'Resolved' ? new Date() : undefined;
  complaint.history.push({ status, note, by: req.user.name });
  await complaint.save();
  await complaint.populate(POPULATE_PEOPLE);
  res.json({ success: true, message: 'Complaint updated successfully.', complaint: complaint.toJSON() });
});

/** PATCH /api/admin/complaints/:id/assign  body: { staffId } */
const assignComplaint = asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const result = validateAssignment(req.body);
  assertValid(result);

  const staff = await User.findOne({ _id: result.value.staffId, role: ROLES.STAFF, isActive: { $ne: false } });
  if (!staff) throw new ApiError(400, 'Please choose an active staff member.');

  const complaint = await Complaint.findById(req.params.id);
  if (!complaint) throw new ApiError(404, 'Complaint not found.');
  if (CLOSED_STATUSES.includes(complaint.status)) throw new ApiError(400, 'This complaint is already closed.');

  complaint.assignedTo = staff._id;
  if (OPEN_ASSIGNABLE_STATUSES.includes(complaint.status)) complaint.status = 'Assigned';
  complaint.history.push({ status: complaint.status, note: `Assigned to ${staff.name}`, by: req.user.name });
  await complaint.save();
  await complaint.populate(POPULATE_PEOPLE);
  res.json({ success: true, message: `Complaint assigned to ${staff.name}.`, complaint: complaint.toJSON() });
});

/** DELETE /api/admin/complaints/:id - removes spam or duplicates, including the stored photo. */
const deleteComplaint = asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const complaint = await Complaint.findByIdAndDelete(req.params.id);
  if (!complaint) throw new ApiError(404, 'Complaint not found.');
  if (complaint.imageUrl) await deleteUploadedImage(complaint.imageUrl);
  res.json({ success: true, message: 'Complaint deleted.' });
});

module.exports = {
  getMeta, getStats, getMapComplaints, trackComplaint, createComplaint, getMyComplaints, submitFeedback,
  listManagedComplaints, updateComplaintStatus, assignComplaint, deleteComplaint
};

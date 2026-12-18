'use strict';

/** Single source of truth shared with the React client through GET /api/meta. */
const ROLES = Object.freeze({ CITIZEN: 'citizen', STAFF: 'staff', ADMIN: 'admin' });
const ROLE_LIST = Object.freeze(Object.values(ROLES));

const CATEGORIES = Object.freeze([
  'Garbage Collection',
  'Overflowing Bin',
  'Illegal Dumping',
  'Drainage / Sewerage',
  'Street Cleaning',
  'Other'
]);

const STATUSES = Object.freeze(['Submitted', 'Verified', 'Assigned', 'In Progress', 'Resolved', 'Rejected']);

/** Map marker colours. Resolved complaints are green. */
const STATUS_COLORS = Object.freeze({
  Submitted: '#d99a00',
  Verified: '#2f6fd0',
  Assigned: '#12a3b4',
  'In Progress': '#7c4dd8',
  Resolved: '#1f9d55',
  Rejected: '#d64545'
});

const CLOSED_STATUSES = Object.freeze(['Resolved', 'Rejected']);
const OPEN_ASSIGNABLE_STATUSES = Object.freeze(['Submitted', 'Verified', 'Assigned']);
const STAFF_ALLOWED_STATUSES = Object.freeze(['In Progress', 'Resolved']);
/** "Assigned" is only reachable through the assign endpoint so that it always has an assignee. */
const ADMIN_SETTABLE_STATUSES = Object.freeze(STATUSES.filter((status) => status !== 'Assigned'));

const OTP_PURPOSES = Object.freeze({ ADMIN_LOGIN: 'admin-login', ADMIN_SETUP: 'admin-setup', USER_VERIFY: 'user-verify', PASSWORD_RESET: 'password-reset' });

/** Loose bounding box around Pakistan; protects the map data from garbage coordinates. */
const MAP_BOUNDS = Object.freeze({ minLat: 23, maxLat: 38, minLng: 60, maxLng: 78 });

module.exports = {
  ROLES, ROLE_LIST, CATEGORIES, STATUSES, STATUS_COLORS, CLOSED_STATUSES,
  OPEN_ASSIGNABLE_STATUSES, STAFF_ALLOWED_STATUSES, ADMIN_SETTABLE_STATUSES,
  OTP_PURPOSES, MAP_BOUNDS
};

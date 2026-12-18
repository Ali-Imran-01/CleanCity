'use strict';

/**
 * Pure input validation helpers (no database or Express imports) so they are easy to test.
 * Each validateX() returns { value, errors } and never throws.
 */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;
const TRACKING_ID_RE = /^CC-\d{8}-[A-F0-9]{6}$/;

const text = (value) => (value === undefined || value === null ? '' : String(value)).trim();
const raw = (value) => (value === undefined || value === null ? '' : String(value));

const normalizeEmail = (value) => text(value).toLowerCase();
const isValidEmail = (email) => email.length > 0 && email.length <= 254 && EMAIL_RE.test(email);
const isValidObjectId = (value) => typeof value === 'string' && OBJECT_ID_RE.test(value);
const isValidTrackingId = (value) => TRACKING_ID_RE.test(value);
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function maskEmail(email) {
  const [local = '', domain = ''] = String(email).split('@');
  if (!domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(3, local.length - visible.length))}@${domain}`;
}

/** Returns an error message, or null when the password is acceptable. */
function passwordError(password) {
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (password.length > 72) return 'Password cannot be longer than 72 characters.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Password must include at least one letter and one number.';
  return null;
}

function nameError(name) {
  if (name.length < 2 || name.length > 80) return 'Name must be between 2 and 80 characters.';
  return null;
}

function collect(...messages) {
  return messages.filter(Boolean);
}

function validateRegistration(body = {}) {
  const value = { name: text(body.name), email: normalizeEmail(body.email), password: raw(body.password) };
  const errors = collect(
    nameError(value.name),
    isValidEmail(value.email) ? null : 'Please enter a valid email address.',
    passwordError(value.password)
  );
  return { value, errors };
}

function validateLogin(body = {}) {
  const value = { email: normalizeEmail(body.email), password: raw(body.password) };
  const errors = collect(
    value.email && value.password ? null : 'Email and password are required.',
    value.email.length > 254 || value.password.length > 200 ? 'Email or password is too long.' : null
  );
  return { value, errors };
}

function validateOtpSubmission(body = {}) {
  const value = { challengeToken: text(body.challengeToken), code: text(body.code) };
  const errors = collect(
    value.challengeToken ? null : 'The verification session is missing. Please start again.',
    /^\d{6}$/.test(value.code) ? null : 'Enter the 6-digit code that was emailed to you.'
  );
  return { value, errors };
}

function validateSetupRequest(body = {}) {
  const value = { setupKey: raw(body.setupKey), name: text(body.name), email: normalizeEmail(body.email) };
  const errors = collect(
    value.setupKey ? null : 'The setup key is required.',
    nameError(value.name),
    isValidEmail(value.email) ? null : 'Please enter a valid email address.'
  );
  return { value, errors };
}

function validateSetupVerify(body = {}, codeRequired = true) {
  const password = raw(body.password);
  if (!codeRequired) {
    const challengeToken = text(body.challengeToken);
    return {
      value: { challengeToken, code: '', password },
      errors: collect(challengeToken ? null : 'The setup session is missing. Please start again.', passwordError(password))
    };
  }
  const base = validateOtpSubmission(body);
  return { value: { ...base.value, password }, errors: collect(...base.errors, passwordError(password)) };
}

function validateForgotPassword(body = {}) {
  const value = { email: normalizeEmail(body.email) };
  return { value, errors: collect(isValidEmail(value.email) ? null : 'Please enter a valid email address.') };
}

/** { challengeToken, code, password } for the second step of a password reset. */
function validatePasswordReset(body = {}) {
  return validateSetupVerify(body, true);
}

function parseCoordinates(latRaw, lngRaw, bounds) {
  const hasLat = text(latRaw) !== '';
  const hasLng = text(lngRaw) !== '';
  if (!hasLat && !hasLng) return { value: null };
  if (hasLat !== hasLng) return { error: 'Both latitude and longitude are required for a map location.' };
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { error: 'The pinned map location is not valid.' };
  }
  if (bounds && (lat < bounds.minLat || lat > bounds.maxLat || lng < bounds.minLng || lng > bounds.maxLng)) {
    return { error: 'The pinned location must be inside Pakistan.' };
  }
  const round = (n) => Math.round(n * 1e6) / 1e6;
  return { value: { lat: round(lat), lng: round(lng) } };
}

function validateComplaint(body = {}, { categories, locations, bounds }) {
  const value = {
    title: text(body.title),
    description: text(body.description),
    category: text(body.category),
    province: text(body.province),
    city: text(body.city),
    area: text(body.area),
    address: text(body.address)
  };
  const coords = parseCoordinates(body.lat, body.lng, bounds);
  const errors = collect(
    value.title.length < 5 || value.title.length > 100 ? 'Complaint title must be between 5 and 100 characters.' : null,
    value.description.length < 15 || value.description.length > 2000 ? 'Description must be between 15 and 2,000 characters.' : null,
    categories.includes(value.category) ? null : 'Please choose a valid complaint category.',
    Object.prototype.hasOwnProperty.call(locations, value.province) && locations[value.province].includes(value.city)
      ? null : 'Please choose a valid province and city.',
    value.area.length < 2 || value.area.length > 100 ? 'Area / neighbourhood must be between 2 and 100 characters.' : null,
    value.address.length > 250 ? 'Address cannot be longer than 250 characters.' : null,
    coords.error || null
  );
  if (coords.value) Object.assign(value, coords.value);
  return { value, errors };
}

function validateStatusUpdate(body = {}, allowedStatuses) {
  const value = { status: text(body.status), note: text(body.note) };
  const errors = collect(
    allowedStatuses.includes(value.status) ? null : 'Please choose a valid complaint status.',
    value.note.length > 500 ? 'The progress note cannot be longer than 500 characters.' : null,
    value.status === 'Rejected' && !value.note ? 'A reason is required when rejecting a complaint.' : null
  );
  return { value, errors };
}

function validateFeedback(body = {}) {
  const rating = Number(body.rating);
  const value = { rating, comment: text(body.comment) };
  const errors = collect(
    Number.isInteger(rating) && rating >= 1 && rating <= 5 ? null : 'Rating must be a whole number from 1 to 5.',
    value.comment.length > 500 ? 'Feedback cannot be longer than 500 characters.' : null
  );
  return { value, errors };
}

function validateAssignment(body = {}) {
  const value = { staffId: text(body.staffId) };
  return { value, errors: collect(isValidObjectId(value.staffId) ? null : 'Please choose a valid staff member.') };
}

function validateActiveToggle(body = {}) {
  const flag = body.isActive;
  const valid = typeof flag === 'boolean' || flag === 'true' || flag === 'false';
  return {
    value: { isActive: flag === true || flag === 'true' },
    errors: collect(valid ? null : 'isActive must be true or false.')
  };
}

/** Parses ?page= and ?limit= into safe numbers. */
function parsePagination(query = {}, { defaultLimit = 10, maxLimit = 50 } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

const paginationMeta = ({ page, limit }, total) => ({ page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });

module.exports = {
  normalizeEmail, isValidEmail, isValidObjectId, isValidTrackingId, escapeRegex, maskEmail,
  passwordError, parseCoordinates, parsePagination, paginationMeta,
  validateRegistration, validateLogin, validateOtpSubmission, validateSetupRequest, validateSetupVerify, validateForgotPassword, validatePasswordReset,
  validateComplaint, validateStatusUpdate, validateFeedback, validateAssignment, validateActiveToggle
};

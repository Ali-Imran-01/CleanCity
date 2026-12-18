'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const v = require('../utils/validators');
const locations = require('../config/locations');
const { CATEGORIES, MAP_BOUNDS } = require('../config/constants');

const ctx = { categories: CATEGORIES, locations, bounds: MAP_BOUNDS };
const goodComplaint = {
  title: 'Garbage not collected', description: 'The bin has been overflowing for three days now.',
  category: 'Garbage Collection', province: 'Punjab', city: 'Lahore', area: 'Johar Town'
};

test('email helpers', () => {
  assert.equal(v.normalizeEmail('  Ali@Example.COM '), 'ali@example.com');
  assert.ok(v.isValidEmail('ali@example.com'));
  assert.ok(!v.isValidEmail('ali@example'));
  assert.ok(!v.isValidEmail('not an email@x.com'));
  assert.equal(v.maskEmail('administrator@example.com'), 'ad***********@example.com');
});

test('password rules: length, letter and number', () => {
  assert.ok(v.passwordError('short1'));
  assert.ok(v.passwordError('onlyletters'));
  assert.ok(v.passwordError('12345678'));
  assert.ok(v.passwordError('a1'.repeat(40)));
  assert.equal(v.passwordError('goodpass1'), null);
});

test('registration validation', () => {
  assert.equal(v.validateRegistration({ name: 'Ali', email: 'ali@example.com', password: 'goodpass1' }).errors.length, 0);
  assert.ok(v.validateRegistration({ name: 'A', email: 'bad', password: 'x' }).errors.length >= 3);
  // Role can never be supplied by the browser: it is simply not part of the validated value.
  const { value } = v.validateRegistration({ name: 'Ali', email: 'ali@example.com', password: 'goodpass1', role: 'admin' });
  assert.equal(value.role, undefined);
});

test('object ids and tracking ids', () => {
  assert.ok(v.isValidObjectId('507f1f77bcf86cd799439011'));
  assert.ok(!v.isValidObjectId('123'));
  assert.ok(!v.isValidObjectId({ $ne: null }));
  assert.ok(v.isValidTrackingId('CC-20261129-A1B2C3'));
  assert.ok(!v.isValidTrackingId('cc-20261129-a1b2c3'));
  assert.ok(!v.isValidTrackingId('CC-1-ZZZZZZ'));
});

test('complaint validation accepts a good complaint and rejects bad ones', () => {
  assert.equal(v.validateComplaint(goodComplaint, ctx).errors.length, 0);
  assert.ok(v.validateComplaint({ ...goodComplaint, title: 'abc' }, ctx).errors.length);
  assert.ok(v.validateComplaint({ ...goodComplaint, category: 'Nope' }, ctx).errors.length);
  assert.ok(v.validateComplaint({ ...goodComplaint, city: 'Karachi' }, ctx).errors.length, 'city must belong to the province');
  assert.ok(v.validateComplaint({ ...goodComplaint, province: '__proto__' }, ctx).errors.length);
  assert.ok(v.validateComplaint({ ...goodComplaint, province: 'constructor' }, ctx).errors.length);
});

test('map coordinates: both or neither, valid numbers, inside Pakistan', () => {
  const ok = v.validateComplaint({ ...goodComplaint, lat: '31.5204', lng: '74.3587' }, ctx);
  assert.equal(ok.errors.length, 0);
  assert.equal(ok.value.lat, 31.5204);
  assert.equal(ok.value.lng, 74.3587);
  assert.ok(v.validateComplaint({ ...goodComplaint, lat: '31.5' }, ctx).errors.length);
  assert.ok(v.validateComplaint({ ...goodComplaint, lat: 'abc', lng: '74' }, ctx).errors.length);
  assert.ok(v.validateComplaint({ ...goodComplaint, lat: '51.5', lng: '-0.12' }, ctx).errors.length, 'London is outside the bounds');
  const none = v.validateComplaint({ ...goodComplaint, lat: '', lng: '' }, ctx);
  assert.equal(none.errors.length, 0);
  assert.equal(none.value.lat, undefined);
});

test('status updates: Rejected needs a reason, unknown statuses are refused', () => {
  const statuses = ['Verified', 'In Progress', 'Resolved', 'Rejected'];
  assert.equal(v.validateStatusUpdate({ status: 'Resolved', note: '' }, statuses).errors.length, 0);
  assert.ok(v.validateStatusUpdate({ status: 'Rejected', note: '' }, statuses).errors.length);
  assert.equal(v.validateStatusUpdate({ status: 'Rejected', note: 'Duplicate report' }, statuses).errors.length, 0);
  assert.ok(v.validateStatusUpdate({ status: 'Hacked' }, statuses).errors.length);
  assert.ok(v.validateStatusUpdate({ status: 'Resolved', note: 'x'.repeat(501) }, statuses).errors.length);
});

test('feedback and toggles', () => {
  assert.equal(v.validateFeedback({ rating: '5', comment: 'Great' }).errors.length, 0);
  assert.ok(v.validateFeedback({ rating: 6 }).errors.length);
  assert.ok(v.validateFeedback({ rating: 2.5 }).errors.length);
  assert.equal(v.validateActiveToggle({ isActive: false }).value.isActive, false);
  assert.ok(v.validateActiveToggle({ isActive: 'maybe' }).errors.length);
  assert.ok(v.validateAssignment({ staffId: 'nope' }).errors.length);
});

test('OTP submission and admin setup validation', () => {
  assert.equal(v.validateOtpSubmission({ challengeToken: 'abc', code: '042917' }).errors.length, 0);
  assert.ok(v.validateOtpSubmission({ challengeToken: 'abc', code: '12ab56' }).errors.length);
  assert.ok(v.validateOtpSubmission({ code: '123456' }).errors.length);
  assert.ok(v.validateSetupVerify({ challengeToken: 't', code: '123456', password: 'weak' }).errors.length);
  assert.equal(v.validateSetupVerify({ challengeToken: 't', code: '123456', password: 'goodpass1' }).errors.length, 0);
  assert.ok(v.validateSetupVerify({ challengeToken: 't', password: 'goodpass1' }).errors.length, 'code is required when OTP is on');
  assert.equal(v.validateSetupVerify({ challengeToken: 't', password: 'goodpass1' }, false).errors.length, 0, 'code not needed when OTP is off');
  assert.ok(v.validateSetupVerify({ password: 'goodpass1' }, false).errors.length, 'setup session token is always needed');
  assert.equal(v.validateSetupRequest({ setupKey: 'k', name: 'Admin', email: 'a@b.co' }).errors.length, 0);
});

test('pagination is clamped and regex escaping is safe', () => {
  assert.deepEqual(v.parsePagination({ page: '3', limit: '10' }), { page: 3, limit: 10, skip: 20 });
  assert.deepEqual(v.parsePagination({ page: '-4', limit: '9999' }, { maxLimit: 50 }), { page: 1, limit: 50, skip: 0 });
  assert.deepEqual(v.parsePagination({}), { page: 1, limit: 10, skip: 0 });
  assert.equal(v.paginationMeta({ page: 1, limit: 10 }, 0).pages, 1);
  assert.equal(v.paginationMeta({ page: 1, limit: 10 }, 25).pages, 3);
  const pattern = new RegExp(v.escapeRegex('(a+)+$'), 'i');
  assert.ok(pattern.test('(a+)+$'));
});

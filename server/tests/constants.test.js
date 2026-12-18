'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const c = require('../config/constants');
const locations = require('../config/locations');

test('every status has a map colour and Resolved is green', () => {
  assert.deepEqual(Object.keys(c.STATUS_COLORS).sort(), [...c.STATUSES].sort());
  const [, r, g, b] = /^#(..)(..)(..)$/.exec(c.STATUS_COLORS.Resolved).map((h) => Number.parseInt(h, 16) || 0);
  assert.ok(g > r && g > b, 'Resolved marker colour must be green');
});

test('role rules: Assigned can only be reached through the assign endpoint', () => {
  assert.ok(!c.ADMIN_SETTABLE_STATUSES.includes('Assigned'));
  assert.deepEqual([...c.STAFF_ALLOWED_STATUSES], ['In Progress', 'Resolved']);
  c.CLOSED_STATUSES.forEach((status) => assert.ok(c.STATUSES.includes(status)));
});

test('location list is well formed', () => {
  const provinces = Object.keys(locations);
  assert.ok(provinces.length >= 7);
  provinces.forEach((province) => {
    assert.ok(Array.isArray(locations[province]) && locations[province].length > 0, province);
    assert.equal(new Set(locations[province]).size, locations[province].length, `duplicate city in ${province}`);
  });
});

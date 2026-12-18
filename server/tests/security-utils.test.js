'use strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-at-least-thirty-two-characters-long';

const test = require('node:test');
const assert = require('node:assert/strict');
const { detectImageType } = require('../utils/imageSignature');
const { sanitizeValue } = require('../middleware/sanitize');
const { generateTrackingId } = require('../utils/trackingId');
const { generateOtpCode, hashOtp, safeEqualHex, safeEqualText } = require('../utils/otp');
const { isValidTrackingId } = require('../utils/validators');
const { assertConfig } = require('../config/env');

test('image type is detected from real file bytes, not from the declared type', () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(16)]);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(8)]);
  assert.equal(detectImageType(jpeg), 'image/jpeg');
  assert.equal(detectImageType(png), 'image/png');
  assert.equal(detectImageType(webp), 'image/webp');
  assert.equal(detectImageType(Buffer.from('<?php echo 1; ?> this is not an image')), null);
  assert.equal(detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);
  assert.equal(detectImageType(Buffer.alloc(3)), null);
});

test('sanitizeValue strips MongoDB operators and dotted keys at any depth', () => {
  const dirty = { email: { $ne: null }, ok: 'yes', nested: { 'a.b': 1, $where: 'x', keep: [{ $gt: 1, fine: 2 }] } };
  assert.deepEqual(sanitizeValue(dirty), { email: {}, ok: 'yes', nested: { keep: [{ fine: 2 }] } });
});

test('tracking ids match the public format and are unique in practice', () => {
  const ids = new Set(Array.from({ length: 500 }, () => generateTrackingId()));
  assert.ok(ids.size > 495);
  ids.forEach((id) => assert.ok(isValidTrackingId(id), id));
  assert.match(generateTrackingId(new Date('2026-11-29T10:00:00Z')), /^CC-20261129-[A-F0-9]{6}$/);
});

test('OTP codes are 6 digits, hashed with a keyed hash and compared safely', () => {
  for (let i = 0; i < 200; i += 1) assert.match(generateOtpCode(), /^\d{6}$/);
  const hash = hashOtp('123456', 'a@b.co', 'admin-login');
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.ok(safeEqualHex(hash, hashOtp('123456', 'a@b.co', 'admin-login')));
  assert.ok(!safeEqualHex(hash, hashOtp('123457', 'a@b.co', 'admin-login')));
  assert.ok(!safeEqualHex(hash, hashOtp('123456', 'other@b.co', 'admin-login')), 'code is bound to the email');
  assert.ok(!safeEqualHex(hash, hashOtp('123456', 'a@b.co', 'admin-setup')), 'code is bound to the purpose');
  assert.ok(!safeEqualHex('', ''));
  assert.ok(safeEqualText('same-key', 'same-key'));
  assert.ok(!safeEqualText('same-key', 'other'));
  assert.ok(!safeEqualText('short', 'a-much-longer-value'));
});

test('assertConfig accepts a strong secret and rejects a weak one', () => {
  assert.doesNotThrow(() => assertConfig());
  const original = process.env.JWT_SECRET;
  // config is read once at start-up, so verify the rule against the exported object directly
  const { config } = require('../config/env');
  config.jwtSecret = 'too-short';
  assert.throws(() => assertConfig(), /JWT_SECRET/);
  config.jwtSecret = original;
});

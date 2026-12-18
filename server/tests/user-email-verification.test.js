'use strict';

/**
 * Citizen email verification (register -> emailed 6-digit code -> verify, resend cooldown, wrong-code lockout,
 * re-claiming an unverified address, older accounts) and forgot-password (emailed reset code, no account
 * enumeration, old sessions rejected after a reset). Runs the real app against an in-memory MongoDB.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');

test('citizen email verification + forgot password (OTP) flow', { timeout: 120000 }, () => {
  const result = spawnSync(process.execPath, [path.join(__dirname, 'helpers', 'userOtpFlow.js')], {
    env: { ...process.env },
    encoding: 'utf8',
    timeout: 110000
  });
  const output = `${result.stdout}\n${result.stderr}`;
  assert.equal(result.status, 0, `Scenario failed:\n${output}`);
  assert.match(output, /checks passed, 0 failed/);
});

'use strict';

/**
 * Runs the full backend scenario (setup, login, OTP, uploads, complaints, status workflow,
 * feedback, user management, deletion, security checks) against the REAL Express app and REAL
 * Mongoose models. MongoDB is replaced by a tiny in-memory server, so no database is needed.
 * One run per administrator mode because configuration is read once per process.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');

const flow = path.join(__dirname, 'helpers', 'apiFlow.js');
const modes = [
  ['otp', 'admin setup + login with an emailed code (OTP on)'],
  ['nootp', 'admin setup + direct admin login (OTP off, local development)'],
  ['bootstrap', 'admin created from ADMIN_EMAIL / ADMIN_PASSWORD in .env']
];

for (const [mode, label] of modes) {
  test(`API end-to-end: ${label}`, { timeout: 120000 }, () => {
    const result = spawnSync(process.execPath, [flow], {
      env: { ...process.env, E2E_MODE: mode },
      encoding: 'utf8',
      timeout: 110000
    });
    const output = `${result.stdout}\n${result.stderr}`;
    assert.equal(result.status, 0, `Scenario "${mode}" failed:\n${output}`);
    assert.match(output, /checks passed, 0 failed/);
  });
}

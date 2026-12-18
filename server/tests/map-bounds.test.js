'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');

/** config is read once per process, so each setting is checked in a fresh Node process. */
const boundsFor = (extraEnv) => {
  const result = spawnSync(process.execPath, ['-e', "console.log(JSON.stringify(require('./config/env').config.mapBounds))"], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, ALLOW_ANY_LOCATION: '', ...extraEnv },
    encoding: 'utf8'
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout.trim());
};

test('pins are limited to Pakistan by default', () => {
  assert.deepEqual(boundsFor({}), { minLat: 23, maxLat: 38, minLng: 60, maxLng: 78 });
});

test('ALLOW_ANY_LOCATION=true lifts the limit (testing only)', () => {
  assert.deepEqual(boundsFor({ ALLOW_ANY_LOCATION: 'true' }), { minLat: -90, maxLat: 90, minLng: -180, maxLng: 180 });
});

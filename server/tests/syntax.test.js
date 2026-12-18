'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

function listJs(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name === 'uploads' ? [] : listJs(full);
    return entry.name.endsWith('.js') ? [full] : [];
  });
}

test('every server file parses (node --check)', () => {
  const files = listJs(path.join(__dirname, '..'));
  assert.ok(files.length > 20, 'expected the full server source tree');
  files.forEach((file) => {
    const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    assert.equal(result.status, 0, `${path.relative(process.cwd(), file)}\n${result.stderr}`);
  });
});

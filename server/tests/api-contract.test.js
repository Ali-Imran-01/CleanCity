'use strict';

/**
 * Verifies that every API call written in client/src/services/*.js has a matching
 * Express route (same HTTP method and URL shape). This catches frontend/backend drift.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const serverDir = path.join(__dirname, '..');
const servicesDir = path.join(serverDir, '..', 'client', 'src', 'services');
const norm = (route) => route.replace(/:[A-Za-z]+/g, ':p').replace(/\/+$/, '') || '/';

function serverEndpoints() {
  const index = fs.readFileSync(path.join(serverDir, 'routes', 'index.js'), 'utf8');
  const endpoints = [];

  for (const m of index.matchAll(/router\.(get|post|patch|delete|put)\(\s*'([^']+)'/g)) {
    endpoints.push(`${m[1].toUpperCase()} ${norm(`/api${m[2]}`)}`);
  }
  for (const m of index.matchAll(/router\.use\(\s*'([^']+)'\s*,\s*(\w+)\s*\)/g)) {
    const [, prefix, variable] = m;
    const required = new RegExp(`const ${variable} = require\\('\\./([^']+)'\\)`).exec(index);
    assert.ok(required, `routes/index.js does not require ${variable}`);
    const source = fs.readFileSync(path.join(serverDir, 'routes', `${required[1]}.js`), 'utf8');
    for (const r of source.matchAll(/router\.(get|post|patch|delete|put)\(\s*'([^']*)'/g)) {
      endpoints.push(`${r[1].toUpperCase()} ${norm(`/api${prefix}${r[2]}`)}`);
    }
  }
  return endpoints;
}

function clientCalls() {
  const calls = [];
  for (const file of fs.readdirSync(servicesDir).filter((name) => name.endsWith('.js'))) {
    const source = fs.readFileSync(path.join(servicesDir, file), 'utf8');
    for (const m of source.matchAll(/api\.(get|post|patch|del|put)\(\s*([`'"])([^`'"]*)\2/g)) {
      const method = m[1] === 'del' ? 'DELETE' : m[1].toUpperCase();
      calls.push({ file, signature: `${method} ${norm(`/api${m[3].replace(/\$\{[^}]*\}/g, ':p')}`)}` });
    }
  }
  return calls;
}

test('every client API call has a matching server route', () => {
  const endpoints = new Set(serverEndpoints());
  const calls = clientCalls();
  assert.ok(endpoints.size >= 20, `expected at least 20 server routes, found ${endpoints.size}`);
  assert.ok(calls.length >= 15, `expected at least 15 client calls, found ${calls.length}`);
  const missing = calls.filter((call) => !endpoints.has(call.signature));
  assert.deepEqual(missing, [], `Client calls without a server route:\n${missing.map((c) => `${c.file}: ${c.signature}`).join('\n')}`);
});

test('every protected or interactive server route is used by the client (no dead endpoints)', () => {
  const used = new Set(clientCalls().map((call) => call.signature));
  const intentionallyUnused = new Set(['GET /api/health']);
  const unused = serverEndpoints().filter((route) => !used.has(route) && !intentionallyUnused.has(route));
  assert.deepEqual(unused, [], `Server routes never called by the client:\n${unused.join('\n')}`);
});

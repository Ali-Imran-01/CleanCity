'use strict';
/* Full API scenario: REAL Express app + REAL Mongoose models against the in-memory fake MongoDB.
   Run by api.e2e.test.js once for each administrator mode (E2E_MODE = otp | nootp | bootstrap). */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startFakeMongo } = require('./fakeMongo');

const SERVER = path.resolve(__dirname, '..', '..');

const MODE = process.env.E2E_MODE || 'otp';
const UPLOADS = path.join(os.tmpdir(), `cleancity-test-uploads-${MODE}-${process.pid}`);
fs.rmSync(UPLOADS, { recursive: true, force: true });

let passed = 0; const failures = [];
const check = (name, condition, detail = '') => {
  if (condition) passed += 1; else { failures.push(`${name} ${detail}`); console.log(`  ✗ ${name} ${detail}`); }
};

(async () => {
  const mongo = await startFakeMongo();
  Object.assign(process.env, {
    NODE_ENV: 'test', JWT_SECRET: 'e2e-secret-that-is-at-least-thirty-two-characters', ADMIN_SETUP_KEY: 'my-setup-key-123',
    MONGODB_URI: `mongodb://127.0.0.1:${mongo.port}/e2e_${MODE}`, UPLOAD_DIR: UPLOADS, BCRYPT_ROUNDS: '4',
    ADMIN_OTP: MODE === 'otp' ? 'on' : 'off', MAX_IMAGE_MB: '1',
    // never send real email or switch on citizen verification just because the developer filled SMTP_* in .env
    USER_OTP: 'off', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: ''
  });
  if (MODE === 'bootstrap') Object.assign(process.env, { ADMIN_EMAIL: 'boot@cleancity.test', ADMIN_PASSWORD: 'BootstrapPass12345', ADMIN_NAME: 'Boot Admin' });

  // capture e-mail "sent" to the console (SMTP is not configured in tests)
  let lastMail = '';
  const realLog = console.log; const realWarn = console.warn;
  console.log = (...a) => { const s = a.join(' '); if (s.includes('DEV EMAIL')) lastMail = s; else realLog(...a); };
  const lastCode = () => (/code is (\d{6})/.exec(lastMail) || [])[1];

  const { config, assertConfig } = require(path.join(SERVER, 'config', 'env'));
  assertConfig();
  const app = require(path.join(SERVER, 'app'));
  const { connectDB, disconnectDB } = require(path.join(SERVER, 'config', 'db'));
  const { ensureBootstrapAdmin } = require(path.join(SERVER, 'utils', 'bootstrapAdmin'));
  await connectDB();
  const mongoose = require('mongoose');
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  const bootResult = await ensureBootstrapAdmin();

  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, { token, json, form } = {}) => {
    const headers = {}; if (token) headers.Authorization = `Bearer ${token}`;
    let body; if (json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); } else if (form) body = form;
    const res = await fetch(base + url, { method, headers, body });
    let data = null; try { data = await res.json(); } catch (e) { /* not json */ }
    return { status: res.status, body: data, res };
  };
  const png = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(120, 7)]);
  const complaintForm = (over = {}, file = { data: png(), type: 'image/png', name: 'photo.png' }) => {
    const f = new FormData();
    Object.entries({ title: 'Garbage not collected', description: 'The bin has been overflowing for three days now.', category: 'Garbage Collection', province: 'Punjab', city: 'Lahore', area: 'Johar Town', address: 'Near the park', lat: '31.5204', lng: '74.3587', ...over })
      .forEach(([k, v]) => { if (v !== null) f.append(k, v); });
    if (file) f.append('image', new Blob([file.data], { type: file.type }), file.name);
    return f;
  };
  const uploadsCount = () => (fs.existsSync(UPLOADS) ? fs.readdirSync(UPLOADS).filter((n) => n !== '.gitkeep').length : 0);

  let r;
  /* ---------- basics ---------- */
  r = await call('GET', '/api/health');
  check('health ok + db connected', r.status === 200 && r.body.database === 'connected', JSON.stringify(r.body));
  r = await call('GET', '/api/meta');
  check('meta lists', r.status === 200 && r.body.categories.length === 6 && r.body.statuses.length === 6 && r.body.statusColors.Resolved === '#1f9d55' && r.body.locations.Punjab.includes('Lahore') && r.body.imageMaxMB === 1);
  r = await call('GET', '/api/nope'); check('unknown API route -> JSON 404', r.status === 404 && r.body && r.body.success === false);
  r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad json' });
  check('malformed JSON -> 400', r.status === 400);

  let adminToken;
  if (MODE === 'bootstrap') {
    check('bootstrap admin created from env', bootResult === 'created', bootResult);
    r = await call('GET', '/api/admin/setup/status');
    check('setup not needed after bootstrap', r.body.needsSetup === false);
    r = await call('POST', '/api/auth/login', { json: { email: 'boot@cleancity.test', password: 'BootstrapPass12345' } });
    check('bootstrap admin logs in directly (OTP off)', r.status === 200 && r.body.token && r.body.user.role === 'admin' && !r.body.requiresOtp, JSON.stringify(r.body));
    adminToken = r.body.token;
  } else {
    /* ---------- first-time admin setup ---------- */
    r = await call('GET', '/api/admin/setup/status');
    check('setup needed initially', r.status === 200 && r.body.needsSetup === true && r.body.setupConfigured === true && r.body.otpRequired === (MODE === 'otp'));
    r = await call('POST', '/api/admin/setup/request', { json: { setupKey: 'wrong-key-123456', name: 'Admin One', email: 'admin@cleancity.test' } });
    check('setup rejects wrong key', r.status === 403, JSON.stringify(r.body));
    r = await call('POST', '/api/admin/setup/request', { json: { setupKey: 'my-setup-key-123', name: 'Admin One', email: 'admin@cleancity.test' } });
    check('setup request ok', r.status === 200 && r.body.challengeToken && r.body.otpRequired === (MODE === 'otp'), JSON.stringify(r.body));
    const setupToken = r.body.challengeToken;
    if (MODE === 'otp') {
      check('setup OTP delivered (dev console)', /^\d{6}$/.test(lastCode() || ''));
      r = await call('POST', '/api/admin/setup/request', { json: { setupKey: 'my-setup-key-123', name: 'Admin One', email: 'admin@cleancity.test' } });
      check('setup request cooldown (429)', r.status === 429, JSON.stringify(r.body));
      r = await call('POST', '/api/admin/setup/verify', { json: { challengeToken: setupToken, code: '000000', password: 'StrongPass123' } });
      check('setup rejects wrong code', r.status === 401 && /attempts? left/.test(r.body.message), JSON.stringify(r.body));
    }
    r = await call('POST', '/api/admin/setup/verify', { json: { challengeToken: setupToken, code: lastCode() || '', password: 'weak' } });
    check('setup rejects weak password', r.status === 400, JSON.stringify(r.body));
    r = await call('POST', '/api/admin/setup/verify', { json: { challengeToken: 'garbage', code: lastCode() || '123456', password: 'StrongPass123' } });
    check('setup rejects forged challenge token', r.status === 401);
    r = await call('POST', '/api/admin/setup/verify', { json: { challengeToken: setupToken, code: lastCode() || '', password: 'StrongPass123' } });
    check('setup creates admin + session', r.status === 201 && r.body.token && r.body.user.role === 'admin' && !r.body.user.password, JSON.stringify(r.body));
    adminToken = r.body.token;
    r = await call('GET', '/api/admin/setup/status'); check('setup closed afterwards', r.body.needsSetup === false);
    r = await call('POST', '/api/admin/setup/request', { json: { setupKey: 'my-setup-key-123', name: 'Evil', email: 'evil@x.com' } });
    check('second setup refused (409)', r.status === 409);

    /* ---------- admin login (OTP on / off) ---------- */
    r = await call('POST', '/api/auth/login', { json: { email: 'admin@cleancity.test', password: 'StrongPass123' } });
    if (MODE === 'otp') {
      check('admin login asks for OTP', r.status === 200 && r.body.requiresOtp === true && r.body.challengeToken && !r.body.token, JSON.stringify(r.body));
      const challenge = r.body.challengeToken;
      r = await call('POST', '/api/auth/admin/resend-otp', { json: { challengeToken: challenge } });
      check('resend inside cooldown -> 429', r.status === 429);
      r = await call('POST', '/api/auth/admin/verify-otp', { json: { challengeToken: challenge, code: lastCode() === '999999' ? '111111' : '999999' } });
      check('wrong admin OTP -> 401', r.status === 401);
      r = await call('POST', '/api/auth/admin/verify-otp', { json: { challengeToken: adminToken, code: lastCode() } });
      check('access token cannot be used as OTP challenge', r.status === 401);
      r = await call('POST', '/api/auth/admin/verify-otp', { json: { challengeToken: challenge, code: lastCode() } });
      check('correct admin OTP -> session', r.status === 200 && r.body.token && r.body.user.role === 'admin', JSON.stringify(r.body));
      r = await call('POST', '/api/auth/admin/verify-otp', { json: { challengeToken: challenge, code: lastCode() } });
      check('OTP cannot be reused', r.status === 401);
      // brute force: 5 wrong guesses burn the code
      r = await call('POST', '/api/auth/login', { json: { email: 'admin@cleancity.test', password: 'StrongPass123' } });
      const ch2 = r.body.challengeToken; const real = lastCode(); const wrong = real === '123456' ? '654321' : '123456';
      let last; for (let i = 0; i < 5; i += 1) last = await call('POST', '/api/auth/admin/verify-otp', { json: { challengeToken: ch2, code: wrong } });
      r = await call('POST', '/api/auth/admin/verify-otp', { json: { challengeToken: ch2, code: real } });
      check('OTP locked after 5 wrong attempts (even the right code fails)', r.status === 401, JSON.stringify(r.body));
    } else {
      check('admin login is direct when OTP is off', r.status === 200 && r.body.token && !r.body.requiresOtp, JSON.stringify(r.body));
    }
  }
  check('admin token present', Boolean(adminToken));
  r = await call('GET', '/api/auth/me', { token: adminToken });
  check('/auth/me returns admin without password', r.status === 200 && r.body.user.role === 'admin' && r.body.user.password === undefined && r.body.user.id);

  /* ---------- citizens ---------- */
  r = await call('POST', '/api/auth/register', { json: { name: 'Ali Khan', email: 'ali@example.com', password: 'AliPass123', role: 'admin' } });
  check('register creates a CITIZEN even if role=admin is sent', r.status === 201 && r.body.user.role === 'citizen', JSON.stringify(r.body));
  const aliToken = r.body.token;
  r = await call('POST', '/api/auth/register', { json: { name: 'Ali Again', email: 'ALI@example.com', password: 'AliPass123' } });
  check('duplicate email (case-insensitive) -> 409', r.status === 409);
  r = await call('POST', '/api/auth/register', { json: { name: 'Sara', email: 'sara@example.com', password: 'SaraPass123' } });
  const saraToken = r.body.token;
  r = await call('POST', '/api/auth/register', { json: { name: 'X', email: 'bad', password: 'x' } });
  check('register validation -> 400', r.status === 400 && r.body.errors.length >= 3);
  r = await call('POST', '/api/auth/login', { json: { email: { $ne: null }, password: { $ne: null } } });
  check('NoSQL operator injection in login rejected', r.status === 400 || r.status === 401, String(r.status));
  r = await call('POST', '/api/auth/login', { json: { email: 'ali@example.com', password: 'AliPass123' } });
  check('citizen login', r.status === 200 && r.body.token && r.body.user.email === 'ali@example.com');
  r = await call('GET', '/api/auth/me'); check('/auth/me without token -> 401', r.status === 401);
  r = await call('GET', '/api/auth/me', { token: 'not.a.jwt' }); check('/auth/me bad token -> 401', r.status === 401);
  for (let i = 0; i < 5; i += 1) r = await call('POST', '/api/auth/login', { json: { email: 'sara@example.com', password: 'WrongPass999' } });
  r = await call('POST', '/api/auth/login', { json: { email: 'sara@example.com', password: 'SaraPass123' } });
  check('account locks after 5 failed logins (429), even with the right password', r.status === 429, JSON.stringify(r.body));
  r = await call('POST', '/api/auth/register', { json: { name: 'Omar', email: 'omar@example.com', password: 'OmarPass123' } });
  const omarToken = r.body.token;

  /* ---------- staff ---------- */
  r = await call('POST', '/api/admin/staff', { token: aliToken, json: { name: 'Hacker', email: 'h@x.com', password: 'HackPass123' } });
  check('citizen cannot create staff (403)', r.status === 403);
  r = await call('POST', '/api/admin/staff', { token: adminToken, json: { name: 'Staff Sam', email: 'sam@cleancity.test', password: 'StaffPass123' } });
  check('admin creates staff', r.status === 201 && r.body.user.role === 'staff', JSON.stringify(r.body));
  const staffId = r.body.user.id;
  r = await call('POST', '/api/auth/login', { json: { email: 'sam@cleancity.test', password: 'StaffPass123' } });
  const staffToken = r.body.token; check('staff login (no OTP)', r.status === 200 && staffToken);
  r = await call('GET', '/api/admin/staff', { token: adminToken });
  check('staff drop-down list', r.status === 200 && r.body.staff.length === 1 && r.body.staff[0].id === staffId);

  /* ---------- complaints + images ---------- */
  r = await call('POST', '/api/complaints', { form: complaintForm() });
  check('create complaint without login -> 401', r.status === 401);
  check('…and no file was stored', uploadsCount() === 0);
  r = await call('POST', '/api/complaints', { token: aliToken, form: complaintForm({}, { data: Buffer.from('<?php system($_GET[1]); ?>'.padEnd(80, ' ')), type: 'image/png', name: 'evil.png' }) });
  check('fake PNG (wrong real content) -> 400', r.status === 400 && /valid JPG, PNG or WEBP/.test(r.body.message), JSON.stringify(r.body));
  check('…and the fake file was deleted', uploadsCount() === 0);
  r = await call('POST', '/api/complaints', { token: aliToken, form: complaintForm({}, { data: Buffer.from('hello world'), type: 'text/plain', name: 'a.txt' }) });
  check('non-image type -> 400', r.status === 400 && /Only JPG, PNG and WEBP/.test(r.body.message), JSON.stringify(r.body));
  r = await call('POST', '/api/complaints', { token: aliToken, form: complaintForm({}, { data: Buffer.concat([png(), Buffer.alloc(1.5 * 1024 * 1024)]), type: 'image/png', name: 'big.png' }) });
  check('image over the size limit -> 400', r.status === 400 && /too large/.test(r.body.message), JSON.stringify(r.body));
  check('…and nothing left on disk', uploadsCount() === 0);
  r = await call('POST', '/api/complaints', { token: aliToken, form: complaintForm({ title: 'abc' }) });
  check('validation error -> 400 + uploaded file cleaned up', r.status === 400 && uploadsCount() === 0, `${r.status} files=${uploadsCount()}`);
  r = await call('POST', '/api/complaints', { token: aliToken, form: complaintForm({ lat: '51.5', lng: '-0.12' }) });
  check('pin outside Pakistan -> 400', r.status === 400 && /inside Pakistan/.test(r.body.message), JSON.stringify(r.body));
  r = await call('POST', '/api/complaints', { token: aliToken, form: complaintForm({ city: 'Karachi' }) });
  check('city not in province -> 400', r.status === 400);
  r = await call('POST', '/api/complaints', { token: aliToken, form: complaintForm({ area: '<img src=x onerror=alert(1)>' }) });
  check('hostile text is accepted as DATA (rendered as text by React)', r.status === 201);
  const xssId = r.body.complaint.id;

  r = await call('POST', '/api/complaints', { token: aliToken, form: complaintForm() });
  check('create complaint with photo + pin', r.status === 201 && /^CC-\d{8}-[A-F0-9]{6}$/.test(r.body.complaint.trackingId) && /^\/uploads\/[a-f0-9]{32}\.png$/.test(r.body.complaint.imageUrl) && r.body.complaint.status === 'Submitted' && r.body.complaint.history.length === 1 && r.body.complaint.lat === 31.5204, JSON.stringify(r.body));
  const c1 = r.body.complaint;
  check('photo stored on disk (2 files: xss one + this one)', uploadsCount() === 2);
  r = await fetch(base + c1.imageUrl);
  check('photo served back with image/png + nosniff', r.status === 200 && r.headers.get('content-type') === 'image/png' && r.headers.get('x-content-type-options') === 'nosniff');
  r = await call('POST', '/api/complaints', { token: omarToken, form: complaintForm({ title: 'Blocked drain near school', category: 'Drainage / Sewerage', city: 'Karachi', province: 'Sindh', lat: '24.8607', lng: '67.0011' }, null) });
  check('complaint without a photo', r.status === 201 && r.body.complaint.imageUrl === '', JSON.stringify(r.body));
  const c2 = r.body.complaint;

  /* ---------- public endpoints ---------- */
  r = await call('GET', `/api/complaints/track/${c1.trackingId.toLowerCase()}`);
  check('track (case-insensitive) hides private data', r.status === 200 && r.body.complaint.trackingId === c1.trackingId && r.body.complaint.submittedBy === undefined && r.body.complaint.imageUrl === undefined && r.body.complaint.history[0].by === undefined && r.body.complaint.history.length === 1, JSON.stringify(r.body));
  r = await call('GET', '/api/complaints/track/CC-1-BAD'); check('track bad format -> 404', r.status === 404);
  r = await call('GET', '/api/complaints/track/CC-20200101-ABCDEF'); check('track unknown -> 404', r.status === 404);
  r = await call('GET', '/api/complaints/stats');
  check('stats', r.status === 200 && r.body.stats.total === 3 && r.body.stats.byStatus.Submitted === 3 && r.body.stats.byStatus.Resolved === 0 && r.body.stats.inProgress === 0, JSON.stringify(r.body));
  r = await call('GET', '/api/complaints/map');
  check('map returns pinned complaints without personal data', r.status === 200 && r.body.complaints.length === 3 && r.body.complaints[0].lat !== undefined && r.body.complaints[0].description === undefined && r.body.complaints[0].submittedBy === undefined, JSON.stringify(r.body).slice(0, 300));
  r = await call('GET', '/api/complaints/map?status=Resolved'); check('map status filter', r.body.complaints.length === 0);

  /* ---------- manage: list / filter / assign / status ---------- */
  r = await call('GET', '/api/admin/complaints', { token: aliToken }); check('citizen cannot list managed complaints (403)', r.status === 403);
  r = await call('GET', '/api/admin/complaints?limit=2', { token: adminToken });
  check('admin list is paginated + populated', r.status === 200 && r.body.complaints.length === 2 && r.body.pagination.total === 3 && r.body.pagination.pages === 2 && r.body.complaints[0].submittedBy.email, JSON.stringify(r.body.pagination));
  r = await call('GET', '/api/admin/complaints?q=drain', { token: adminToken }); check('admin search', r.body.complaints.length === 1 && r.body.complaints[0].id === c2.id);
  r = await call('GET', '/api/admin/complaints?q=' + encodeURIComponent('(a+)+$'), { token: adminToken }); check('regex-special search is safe', r.status === 200 && r.body.complaints.length === 0);
  r = await call('GET', '/api/admin/complaints?category=' + encodeURIComponent('Drainage / Sewerage'), { token: adminToken }); check('admin category filter', r.body.complaints.length === 1);
  r = await call('GET', '/api/admin/complaints', { token: staffToken }); check('staff sees only assigned complaints (none yet)', r.status === 200 && r.body.complaints.length === 0);

  r = await call('PATCH', `/api/admin/complaints/${c1.id}/assign`, { token: adminToken, json: { staffId: 'nope' } }); check('assign invalid staff id -> 400', r.status === 400);
  r = await call('PATCH', `/api/admin/complaints/${c1.id}/assign`, { token: staffToken, json: { staffId } }); check('staff cannot assign (403)', r.status === 403);
  r = await call('PATCH', `/api/admin/complaints/${c1.id}/assign`, { token: adminToken, json: { staffId } });
  check('admin assigns -> status Assigned + populated assignee + history', r.status === 200 && r.body.complaint.status === 'Assigned' && r.body.complaint.assignedTo.name === 'Staff Sam' && r.body.complaint.history.length === 2, JSON.stringify(r.body));
  r = await call('PATCH', `/api/admin/complaints/${c1.id}/status`, { token: adminToken, json: { status: 'Assigned' } }); check('admin cannot set Assigned directly (400)', r.status === 400);
  r = await call('PATCH', `/api/admin/complaints/${c1.id}/status`, { token: adminToken, json: { status: 'Rejected', note: '' } }); check('Rejected needs a reason (400)', r.status === 400);
  r = await call('PATCH', `/api/admin/complaints/${c2.id}/status`, { token: staffToken, json: { status: 'Resolved' } }); check('staff cannot touch an unassigned complaint (403)', r.status === 403);
  r = await call('PATCH', `/api/admin/complaints/${c1.id}/status`, { token: staffToken, json: { status: 'Verified' } }); check('staff cannot set Verified (403)', r.status === 403);
  r = await call('GET', '/api/admin/complaints', { token: staffToken }); check('staff now sees their assigned complaint', r.body.complaints.length === 1 && r.body.complaints[0].id === c1.id);
  r = await call('POST', `/api/complaints/${c1.id}/feedback`, { token: aliToken, json: { rating: 5 } }); check('feedback before resolution -> 404', r.status === 404);
  r = await call('PATCH', `/api/admin/complaints/${c1.id}/status`, { token: staffToken, json: { status: 'In Progress', note: 'Team on the way' } });
  check('staff sets In Progress with a public note', r.status === 200 && r.body.complaint.status === 'In Progress' && r.body.complaint.staffNote === 'Team on the way');
  r = await call('GET', '/api/complaints/stats'); check('stats count In Progress', r.body.stats.inProgress === 1 && r.body.stats.byStatus.Assigned === 0);
  r = await call('PATCH', `/api/admin/complaints/${c1.id}/status`, { token: staffToken, json: { status: 'Resolved', note: 'Garbage collected' } });
  check('staff resolves -> resolvedAt set', r.status === 200 && r.body.complaint.status === 'Resolved' && r.body.complaint.resolvedAt, JSON.stringify(r.body));
  r = await call('PATCH', `/api/admin/complaints/${c1.id}/assign`, { token: adminToken, json: { staffId } }); check('closed complaint cannot be reassigned (400)', r.status === 400);
  r = await call('GET', `/api/complaints/track/${c1.trackingId}`);
  check('public tracking shows the timeline + note', r.body.complaint.status === 'Resolved' && r.body.complaint.staffNote === 'Garbage collected' && r.body.complaint.history.length === 4 && r.body.complaint.resolvedAt);
  r = await call('PATCH', `/api/admin/complaints/${c2.id}/status`, { token: adminToken, json: { status: 'Rejected', note: 'Duplicate report' } });
  check('admin rejects with a reason', r.status === 200 && r.body.complaint.status === 'Rejected');
  r = await call('PATCH', '/api/admin/complaints/not-an-id/status', { token: adminToken, json: { status: 'Resolved' } }); check('bad complaint id -> 400', r.status === 400);

  /* ---------- feedback + my complaints ---------- */
  r = await call('POST', `/api/complaints/${c1.id}/feedback`, { token: omarToken, json: { rating: 5 } }); check("another citizen cannot rate someone else's complaint (404)", r.status === 404);
  r = await call('POST', `/api/complaints/${c1.id}/feedback`, { token: aliToken, json: { rating: 9 } }); check('rating out of range -> 400', r.status === 400);
  r = await call('POST', `/api/complaints/${c1.id}/feedback`, { token: aliToken, json: { rating: 4, comment: 'Quick service' } }); check('owner rates resolved complaint', r.status === 200 && r.body.complaint.feedback.rating === 4);
  r = await call('POST', `/api/complaints/${c1.id}/feedback`, { token: aliToken, json: { rating: 5 } }); check('second feedback -> 409', r.status === 409);
  r = await call('GET', '/api/complaints/mine?limit=1&page=2', { token: aliToken });
  check('my complaints: only mine, paginated', r.status === 200 && r.body.pagination.total === 2 && r.body.pagination.pages === 2 && r.body.complaints.length === 1, JSON.stringify(r.body.pagination));
  r = await call('GET', '/api/complaints/mine?status=Resolved', { token: aliToken }); check('my complaints status filter + feedback visible', r.body.complaints.length === 1 && r.body.complaints[0].feedback.rating === 4);
  r = await call('GET', '/api/complaints/mine', { token: omarToken }); check("other citizen's list is separate", r.body.complaints.length === 1 && r.body.complaints[0].id === c2.id);
  r = await call('GET', '/api/complaints/map?status=Resolved'); check('map: resolved complaint present (colour is client-side from /meta)', r.body.complaints.length === 1 && r.body.complaints[0].status === 'Resolved');

  /* ---------- user management ---------- */
  r = await call('GET', '/api/admin/users?role=staff', { token: adminToken }); check('list users by role', r.status === 200 && r.body.users.length === 1 && r.body.users[0].email === 'sam@cleancity.test' && r.body.users[0].password === undefined);
  r = await call('GET', '/api/admin/users?q=ali', { token: adminToken }); check('search users', r.body.users.length === 1 && r.body.users[0].email === 'ali@example.com');
  r = await call('GET', '/api/admin/users', { token: adminToken }); check('list all users', r.body.pagination.total === 5, String(r.body.pagination.total));
  r = await call('PATCH', `/api/admin/users/${staffId}/active`, { token: adminToken, json: { isActive: false } }); check('deactivate staff', r.status === 200 && r.body.user.isActive === false);
  r = await call('POST', '/api/auth/login', { json: { email: 'sam@cleancity.test', password: 'StaffPass123' } }); check('deactivated user cannot log in (403)', r.status === 403);
  r = await call('GET', '/api/auth/me', { token: staffToken }); check('deactivated user\'s existing token stops working (401)', r.status === 401);
  r = await call('GET', '/api/admin/staff', { token: adminToken }); check('deactivated staff leave the assign list', r.body.staff.length === 0);
  r = await call('PATCH', `/api/admin/users/${staffId}/active`, { token: adminToken, json: { isActive: true } }); check('reactivate staff', r.status === 200 && r.body.user.isActive === true);
  r = await call('GET', '/api/auth/me', { token: staffToken }); check('reactivated user can use the old token again', r.status === 200);
  const adminUser = (await call('GET', '/api/admin/users?role=admin', { token: adminToken })).body.users[0];
  r = await call('PATCH', `/api/admin/users/${adminUser.id}/active`, { token: adminToken, json: { isActive: false } }); check('administrator cannot be deactivated (400)', r.status === 400);

  /* ---------- delete ---------- */
  r = await call('DELETE', `/api/admin/complaints/${c1.id}`, { token: aliToken }); check('citizen cannot delete (403)', r.status === 403);
  const before = uploadsCount();
  r = await call('DELETE', `/api/admin/complaints/${c1.id}`, { token: adminToken });
  check('admin deletes complaint and its photo', r.status === 200 && uploadsCount() === before - 1 && !fs.existsSync(path.join(UPLOADS, path.basename(c1.imageUrl))), `before=${before} after=${uploadsCount()}`);
  r = await call('DELETE', `/api/admin/complaints/${c1.id}`, { token: adminToken }); check('delete again -> 404', r.status === 404);
  r = await call('DELETE', `/api/admin/complaints/${xssId}`, { token: adminToken }); check('delete the hostile-text complaint', r.status === 200);
  r = await call('GET', '/api/complaints/stats'); check('stats after deletes', r.body.stats.total === 1 && r.body.stats.rejected === 1, JSON.stringify(r.body));

  console.log = realLog; console.warn = realWarn;
  console.log(`\n[${MODE}] ${passed} checks passed, ${failures.length} failed`);
  fs.rmSync(UPLOADS, { recursive: true, force: true });
  server.close(); await disconnectDB(); mongo.close();
  process.exit(failures.length ? 1 : 0);
})().catch((e) => { console.error('E2E CRASH', e); process.exit(2); });

'use strict';
/* Citizen email-verification scenario: REAL Express app + REAL Mongoose models against the in-memory fake MongoDB.
   Run by user-email-verification.test.js. Emails are captured from the development console fallback. */
const path = require('path');
const { startFakeMongo } = require('./fakeMongo');

const SERVER = path.resolve(__dirname, '..', '..');
let passed = 0; const failures = [];
const check = (name, condition, detail = '') => {
  if (condition) passed += 1; else { failures.push(`${name} ${detail}`); console.log(`  ✗ ${name} ${detail}`); }
};

(async () => {
  const mongo = await startFakeMongo();
  Object.assign(process.env, {
    NODE_ENV: 'test', JWT_SECRET: 'e2e-secret-that-is-at-least-thirty-two-characters', ADMIN_SETUP_KEY: 'my-setup-key-123',
    MONGODB_URI: `mongodb://127.0.0.1:${mongo.port}/e2e_userotp`, BCRYPT_ROUNDS: '4',
    ADMIN_OTP: 'off', USER_OTP: 'on', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: ''
  });

  let lastMail = ''; let mailCount = 0;
  const realLog = console.log;
  console.log = (...a) => { const s = a.join(' '); if (s.includes('DEV EMAIL')) { lastMail = s; mailCount += 1; } else realLog(...a); };
  const lastCode = () => (/code is (\d{6})/.exec(lastMail) || [])[1];

  const { config, assertConfig } = require(path.join(SERVER, 'config', 'env'));
  assertConfig();
  const app = require(path.join(SERVER, 'app'));
  const { connectDB, disconnectDB } = require(path.join(SERVER, 'config', 'db'));
  await connectDB();
  const mongoose = require('mongoose');
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  const Otp = require(path.join(SERVER, 'models', 'Otp'));
  const User = require(path.join(SERVER, 'models', 'User'));

  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, { token, json } = {}) => {
    const headers = {}; if (token) headers.Authorization = `Bearer ${token}`;
    let body; if (json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
    const res = await fetch(base + url, { method, headers, body });
    let data = null; try { data = await res.json(); } catch (e) { /* not json */ }
    return { status: res.status, body: data };
  };
  const skipCooldown = (email) => Otp.findOneAndUpdate({ purpose: 'user-verify', email }, { $set: { lastSentAt: new Date(Date.now() - 61000) } });

  check('citizen verification is ON in this scenario', config.userOtpRequired === true);

  /* ---------- register -> code -> verify ---------- */
  let r = await call('POST', '/api/auth/register', { json: { name: 'Sara Khan', email: 'Sara@Example.com', password: 'SaraPass123' } });
  check('register asks for a code instead of giving a session', r.status === 201 && r.body.requiresEmailVerification === true && r.body.challengeToken && !r.body.token && !r.body.user, JSON.stringify(r.body));
  check('response masks the address', /^sa\*+@example\.com$/.test(r.body.email || ''), JSON.stringify(r.body.email));
  check('code emailed (dev console) to the right address', /^\d{6}$/.test(lastCode() || '') && /To: sara@example\.com/.test(lastMail) && /email verification code/.test(lastMail));
  const challenge = r.body.challengeToken;
  const firstCode = lastCode();
  check('user stored as unverified, password hashed', await User.findOne({ email: 'sara@example.com' }).select('+password').then((u) => u && u.emailVerified === false && u.password !== 'SaraPass123' && u.role === 'citizen'));

  r = await call('POST', '/api/auth/login', { json: { email: 'sara@example.com', password: 'SaraPass123' } });
  check('login before verification -> asks for the code, no token', r.status === 200 && r.body.requiresEmailVerification === true && r.body.challengeToken && !r.body.token, JSON.stringify(r.body));
  check('login did not send a second email inside the cooldown (same code still valid)', lastCode() === firstCode);
  r = await call('POST', '/api/auth/login', { json: { email: 'sara@example.com', password: 'WrongPass999' } });
  check('wrong password still rejected', r.status === 401);

  r = await call('POST', '/api/auth/resend-verification', { json: { challengeToken: challenge } });
  check('resend inside cooldown -> 429', r.status === 429, JSON.stringify(r.body));
  r = await call('POST', '/api/auth/verify-email', { json: { challengeToken: 'garbage', code: firstCode } });
  check('forged challenge token -> 401', r.status === 401);
  r = await call('POST', '/api/auth/verify-email', { json: { challengeToken: challenge, code: '12ab56' } });
  check('malformed code -> 400', r.status === 400);
  r = await call('POST', '/api/auth/verify-email', { json: { challengeToken: challenge, code: firstCode === '000000' ? '111111' : '000000' } });
  check('wrong code -> 401 with attempts left', r.status === 401 && /attempts? left/.test(r.body.message), JSON.stringify(r.body));

  await skipCooldown('sara@example.com');
  r = await call('POST', '/api/auth/resend-verification', { json: { challengeToken: challenge } });
  check('resend after cooldown -> 200 and a NEW code', r.status === 200 && Boolean(lastCode()) && lastCode() !== firstCode, JSON.stringify(r.body));
  const code = lastCode();
  r = await call('POST', '/api/auth/verify-email', { json: { challengeToken: challenge, code } });
  check('correct code -> session + verified user', r.status === 200 && r.body.token && r.body.user.email === 'sara@example.com' && r.body.user.emailVerified === true && !r.body.user.password, JSON.stringify(r.body));
  const saraToken = r.body.token;
  r = await call('GET', '/api/auth/me', { token: saraToken }); check('session works', r.status === 200 && r.body.user.email === 'sara@example.com');
  r = await call('POST', '/api/auth/verify-email', { json: { challengeToken: challenge, code } });
  check('code cannot be reused', r.status === 401);
  r = await call('POST', '/api/auth/resend-verification', { json: { challengeToken: challenge } });
  check('resend for an already verified account -> 400', r.status === 400, JSON.stringify(r.body));
  r = await call('POST', '/api/auth/login', { json: { email: 'sara@example.com', password: 'SaraPass123' } });
  check('verified user logs in directly', r.status === 200 && r.body.token && !r.body.requiresEmailVerification);
  r = await call('POST', '/api/auth/register', { json: { name: 'Sara Again', email: 'sara@example.com', password: 'OtherPass123' } });
  check('re-registering a VERIFIED email -> 409', r.status === 409);
  r = await call('POST', '/api/auth/verify-email', { json: { challengeToken: saraToken, code } });
  check('access token cannot be used as a verification challenge', r.status === 401);

  /* ---------- unverified account can be claimed again by the real owner ---------- */
  r = await call('POST', '/api/auth/register', { json: { name: 'Pending Squatter', email: 'omar@example.com', password: 'SquatPass123' } });
  check('squatter registers an address he does not own', r.status === 201 && r.body.requiresEmailVerification);
  r = await call('POST', '/api/auth/register', { json: { name: 'Omar Real', email: 'omar@example.com', password: 'OmarPass123' } });
  check('immediate second attempt is slowed by the cooldown (no email flooding)', r.status === 429, JSON.stringify(r.body));
  await skipCooldown('omar@example.com');
  r = await call('POST', '/api/auth/register', { json: { name: 'Omar Real', email: 'omar@example.com', password: 'OmarPass123' } });
  check('real owner can start over -> new challenge', r.status === 201 && r.body.requiresEmailVerification && r.body.challengeToken, JSON.stringify(r.body));
  const omarChallenge = r.body.challengeToken;
  r = await call('POST', '/api/auth/verify-email', { json: { challengeToken: omarChallenge, code: lastCode() } });
  check('owner verifies and gets the session', r.status === 200 && r.body.user.name === 'Omar Real' && r.body.token, JSON.stringify(r.body));
  r = await call('POST', '/api/auth/login', { json: { email: 'omar@example.com', password: 'SquatPass123' } });
  check("squatter's password no longer works", r.status === 401);
  r = await call('POST', '/api/auth/login', { json: { email: 'omar@example.com', password: 'OmarPass123' } });
  check("owner's password works", r.status === 200 && r.body.token);

  /* ---------- brute force ---------- */
  r = await call('POST', '/api/auth/register', { json: { name: 'Brute Target', email: 'target@example.com', password: 'TargetPass123' } });
  const bChallenge = r.body.challengeToken; const real = lastCode(); const wrong = real === '123456' ? '654321' : '123456';
  for (let i = 0; i < 5; i += 1) await call('POST', '/api/auth/verify-email', { json: { challengeToken: bChallenge, code: wrong } });
  r = await call('POST', '/api/auth/verify-email', { json: { challengeToken: bChallenge, code: real } });
  check('code locked after 5 wrong attempts (even the right one fails)', r.status === 401, JSON.stringify(r.body));

  /* ---------- accounts that existed before this feature ---------- */
  await User.create({ name: 'Old Timer', email: 'old@example.com', password: 'OldPass12345', role: 'citizen' });
  r = await call('POST', '/api/auth/login', { json: { email: 'old@example.com', password: 'OldPass12345' } });
  check('older accounts (no emailVerified field) keep logging in directly', r.status === 200 && r.body.token && !r.body.requiresEmailVerification, JSON.stringify(r.body));

  /* ---------- forgot password ---------- */
  const sub = (t) => JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString()).sub;
  const mailsBefore = mailCount;
  r = await call('POST', '/api/auth/forgot-password', { json: { email: 'nobody@example.com' } });
  check('unknown email: a normal-looking answer and nothing is emailed', r.status === 200 && r.body.challengeToken && r.body.email && mailCount === mailsBefore, JSON.stringify(r.body));
  const unknownShape = Object.keys(r.body).sort().join(); const unknownMsg = r.body.message; const unknownToken = r.body.challengeToken;
  r = await call('POST', '/api/auth/forgot-password', { json: { email: 'not-an-email' } });
  check('invalid email -> 400', r.status === 400);
  r = await call('POST', '/api/auth/reset-password', { json: { challengeToken: unknownToken, code: '123456', password: 'Whatever123' } });
  check('reset for an unknown email fails like a wrong code (401)', r.status === 401, JSON.stringify(r.body));

  r = await call('POST', '/api/auth/forgot-password', { json: { email: 'SARA@example.com' } });
  check('known email: same answer shape and message as unknown', r.status === 200 && Object.keys(r.body).sort().join() === unknownShape && r.body.message === unknownMsg, JSON.stringify(r.body));
  check('known email: reset code emailed to that address', mailCount === mailsBefore + 1 && /To: sara@example\.com/.test(lastMail) && /password reset code/.test(lastMail) && /^\d{6}$/.test(lastCode() || ''));
  check('challenge token does not reveal whether the account exists', sub(r.body.challengeToken) === sub(unknownToken));
  const resetToken = r.body.challengeToken; const resetCode = lastCode();
  r = await call('POST', '/api/auth/forgot-password', { json: { email: 'sara@example.com' } });
  check('second request inside the cooldown: same answer, no extra email', r.status === 200 && mailCount === mailsBefore + 1 && lastCode() === resetCode);

  r = await call('POST', '/api/auth/reset-password', { json: { challengeToken: resetToken, code: resetCode, password: 'weak' } });
  check('weak new password -> 400', r.status === 400, JSON.stringify(r.body));
  r = await call('POST', '/api/auth/reset-password', { json: { challengeToken: 'garbage', code: resetCode, password: 'NewSaraPass1' } });
  check('forged token -> 401', r.status === 401);
  r = await call('POST', '/api/auth/reset-password', { json: { challengeToken: challenge, code: resetCode, password: 'NewSaraPass1' } });
  check('an email-verification token cannot be used to reset a password', r.status === 401);
  r = await call('POST', '/api/auth/reset-password', { json: { challengeToken: resetToken, code: resetCode === '000000' ? '111111' : '000000', password: 'NewSaraPass1' } });
  check('wrong reset code -> 401 with attempts left', r.status === 401 && /attempts? left/.test(r.body.message), JSON.stringify(r.body));

  await new Promise((resolve) => setTimeout(resolve, 1100)); // so the old session is clearly older than the password change
  r = await call('POST', '/api/auth/reset-password', { json: { challengeToken: resetToken, code: resetCode, password: 'NewSaraPass1' } });
  check('correct code + strong password -> password changed (no session handed out)', r.status === 200 && !r.body.token, JSON.stringify(r.body));
  r = await call('POST', '/api/auth/reset-password', { json: { challengeToken: resetToken, code: resetCode, password: 'AnotherPass1' } });
  check('reset code cannot be reused', r.status === 401);
  r = await call('POST', '/api/auth/login', { json: { email: 'sara@example.com', password: 'SaraPass123' } });
  check('old password no longer works', r.status === 401);
  r = await call('POST', '/api/auth/login', { json: { email: 'sara@example.com', password: 'NewSaraPass1' } });
  check('new password works', r.status === 200 && r.body.token && !r.body.requiresEmailVerification, JSON.stringify(r.body));
  const newSaraToken = r.body.token;
  r = await call('GET', '/api/auth/me', { token: saraToken });
  check('a session from BEFORE the reset is rejected', r.status === 401 && /password was changed/.test(r.body.message), JSON.stringify(r.body));
  r = await call('GET', '/api/auth/me', { token: newSaraToken });
  check('a session from AFTER the reset works', r.status === 200);

  for (let i = 0; i < 5; i += 1) await call('POST', '/api/auth/login', { json: { email: 'omar@example.com', password: 'WrongPass999' } });
  r = await call('POST', '/api/auth/login', { json: { email: 'omar@example.com', password: 'OmarPass123' } });
  check('(setup) account locked after 5 wrong passwords', r.status === 429);
  r = await call('POST', '/api/auth/forgot-password', { json: { email: 'omar@example.com' } });
  r = await call('POST', '/api/auth/reset-password', { json: { challengeToken: r.body.challengeToken, code: lastCode(), password: 'OmarNew12345' } });
  check('reset works on a locked account', r.status === 200, JSON.stringify(r.body));
  r = await call('POST', '/api/auth/login', { json: { email: 'omar@example.com', password: 'OmarNew12345' } });
  check('...and the lock is cleared', r.status === 200 && r.body.token, JSON.stringify(r.body));

  const oldTimer = await User.findOne({ email: 'old@example.com' }); oldTimer.isActive = false; await oldTimer.save();
  const mailsBeforeOff = mailCount;
  r = await call('POST', '/api/auth/forgot-password', { json: { email: 'old@example.com' } });
  check('deactivated account: normal-looking answer, nothing emailed', r.status === 200 && r.body.challengeToken && mailCount === mailsBeforeOff);

  await call('POST', '/api/auth/register', { json: { name: 'Pending Pat', email: 'pat@example.com', password: 'PatPass12345' } });
  r = await call('POST', '/api/auth/forgot-password', { json: { email: 'pat@example.com' } });
  r = await call('POST', '/api/auth/reset-password', { json: { challengeToken: r.body.challengeToken, code: lastCode(), password: 'PatNewPass123' } });
  check('an unverified account can reset its password with the emailed code', r.status === 200, JSON.stringify(r.body));
  r = await call('POST', '/api/auth/login', { json: { email: 'pat@example.com', password: 'PatNewPass123' } });
  check('...and is then verified (logs in directly)', r.status === 200 && r.body.token && !r.body.requiresEmailVerification, JSON.stringify(r.body));

  console.log = realLog;
  console.log(`\n[user-otp] ${passed} checks passed, ${failures.length} failed`);
  server.close(); await disconnectDB(); mongo.close();
  process.exit(failures.length ? 1 : 0);
})().catch((e) => { console.error('E2E CRASH', e); process.exit(2); });

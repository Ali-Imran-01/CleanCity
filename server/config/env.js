'use strict';

/**
 * Central, validated configuration. Every other file reads settings from here
 * instead of touching process.env directly.
 */
const path = require('path');
const dotenv = require('dotenv');
const { MAP_BOUNDS } = require('./constants');

const rootDir = path.resolve(__dirname, '..', '..');
dotenv.config({ path: path.join(rootDir, '.env') });

const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const toBool = (value, fallback = false) => {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};
const toList = (value, fallback) => {
  const items = String(value || '').split(',').map((item) => item.trim()).filter(Boolean);
  return items.length ? items : fallback;
};
const toTrustProxy = (value) => {
  if (!value || value === 'false' || value === '0') return false;
  if (value === 'true') return 1;
  const asNumber = Number(value);
  return Number.isInteger(asNumber) ? asNumber : value;
};

const nodeEnv = process.env.NODE_ENV || 'development';
const smtpHost = process.env.SMTP_HOST || '';
const smtpUser = process.env.SMTP_USER || '';
// Google shows app passwords as "abcd efgh ijkl mnop"; the spaces are not part of the password.
const smtpPass = smtpHost.toLowerCase().includes('gmail') ? (process.env.SMTP_PASS || '').replace(/\s+/g, '') : (process.env.SMTP_PASS || '');

const config = {
  rootDir,
  nodeEnv,
  isProd: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: toInt(process.env.PORT, 5000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cleancity',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  bcryptRounds: toInt(process.env.BCRYPT_ROUNDS, 12),
  clientOrigins: toList(process.env.CLIENT_URL, ['http://localhost:5173', 'http://localhost:4173']),
  trustProxy: toTrustProxy(process.env.TRUST_PROXY),
  adminSetupKey: process.env.ADMIN_SETUP_KEY || '',
  // Optional: create the first administrator automatically on start-up (only when no admin exists yet).
  adminBootstrap: {
    name: (process.env.ADMIN_NAME || 'CleanCity Administrator').trim(),
    email: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
    password: process.env.ADMIN_PASSWORD || ''
  },
  otp: {
    length: 6,
    ttlMinutes: 10,
    maxAttempts: 5,
    resendCooldownSeconds: 60
  },
  smtp: {
    host: smtpHost,
    port: toInt(process.env.SMTP_PORT, 587),
    secure: toBool(process.env.SMTP_SECURE, false),
    user: smtpUser,
    pass: smtpPass,
    from: process.env.MAIL_FROM || smtpUser || 'CleanCity <no-reply@cleancity.local>',
    configured: Boolean(smtpHost && smtpUser && smtpPass)
  },
  // Pins must be inside Pakistan. ALLOW_ANY_LOCATION=true lifts that, only to test "current location" from another country.
  mapBounds: toBool(process.env.ALLOW_ANY_LOCATION, false) ? { minLat: -90, maxLat: 90, minLng: -180, maxLng: 180 } : MAP_BOUNDS,
  uploadDir: path.resolve(rootDir, process.env.UPLOAD_DIR || 'server/uploads'),
  maxImageBytes: toInt(process.env.MAX_IMAGE_MB, 5) * 1024 * 1024,
  clientDist: path.join(rootDir, 'client', 'dist')
};

// Administrator emailed-code (OTP) login: ADMIN_OTP=auto|on|off. "auto" = required when SMTP is configured.
// Production always requires it, so a missing SMTP setup can never silently weaken admin sign-in.
const otpSetting = String(process.env.ADMIN_OTP || 'auto').toLowerCase();
config.adminOtpRequired = config.isProd || otpSetting === 'on' || (otpSetting !== 'off' && config.smtp.configured);

// Citizen e-mail verification (6-digit code sent after registration): USER_OTP=auto|on|off, same rules as ADMIN_OTP.
const userOtpSetting = String(process.env.USER_OTP || 'auto').toLowerCase();
config.userOtpRequired = config.isProd || userOtpSetting === 'on' || (userOtpSetting !== 'off' && config.smtp.configured);

/** Throws one readable error that lists everything that must be fixed in .env. */
function assertConfig() {
  const problems = [];
  if (config.jwtSecret.length < 32) {
    problems.push(
      'JWT_SECRET must be at least 32 characters. Generate one with: ' +
      'node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'
    );
  }
  if (config.adminSetupKey && config.adminSetupKey.length < 12) {
    problems.push('ADMIN_SETUP_KEY must be at least 12 characters (or leave it empty to disable admin setup).');
  }
  const { email, password } = config.adminBootstrap;
  if (email && password && password.length < 12) {
    problems.push('ADMIN_PASSWORD must be at least 12 characters (or remove ADMIN_EMAIL / ADMIN_PASSWORD and use the /admin/setup page).');
  }
  if (config.isProd && !config.smtp.configured) {
    problems.push('SMTP_HOST, SMTP_USER and SMTP_PASS are required in production because administrators sign in with an emailed OTP.');
  }
  if (problems.length) {
    throw new Error(`Invalid configuration:\n - ${problems.join('\n - ')}\nEdit the .env file in the project root (see .env.example).`);
  }
}

module.exports = { config, assertConfig };

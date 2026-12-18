'use strict';

const nodemailer = require('nodemailer');
const { config } = require('../config/env');
const ApiError = require('./ApiError');

let transporter;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
      // A blocked port must fail fast instead of leaving the user waiting for minutes.
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000
    });
  }
  return transporter;
}

/**
 * Turns a raw SMTP/network error into a short instruction for the developer (shown in the server console only,
 * never to website visitors). Written around the mistakes people make most often with Gmail.
 */
function explainMailError(error) {
  const text = `${error && error.code ? error.code : ''} ${error && error.responseCode ? error.responseCode : ''} ${error && error.message ? error.message : ''}`;
  const isGmail = config.smtp.host.toLowerCase().includes('gmail');

  if (/534|5\.7\.9|Application-specific password/i.test(text)) {
    return 'Gmail needs an App Password, not your normal Gmail password. Turn on 2-Step Verification, create an App Password at https://myaccount.google.com/apppasswords and put it in SMTP_PASS.';
  }
  if (/535|5\.7\.8|EAUTH|Invalid login|BadCredentials|Username and Password not accepted/i.test(text)) {
    return isGmail
      ? 'Gmail rejected the login. Check that SMTP_USER is the full Gmail address, SMTP_PASS is the 16-character App Password (not the account password) and the App Password was not revoked.'
      : 'The mail server rejected SMTP_USER / SMTP_PASS. Check both values.';
  }
  if (/ETIMEDOUT|ECONNREFUSED|ECONNECTION|ESOCKET|ENOTFOUND|EAI_AGAIN|Greeting never received/i.test(text)) {
    return 'Could not connect to the mail server. Check your internet connection and SMTP_HOST. If port 587 is blocked on this network, try SMTP_PORT=465 with SMTP_SECURE=true.';
  }
  if (/550|5\.4\.5|quota|Daily user sending limit/i.test(text)) {
    return 'The mail account reached its daily sending limit (about 500 emails per day for a free Gmail account). Try again later.';
  }
  return 'See the error above. Check SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER and SMTP_PASS in .env.';
}

/** Opens a connection and logs in, without sending anything. Resolves { ok, hint? }; never throws. */
async function verifyMailConnection() {
  if (!config.smtp.configured) return { ok: false, skipped: true };
  try {
    await getTransporter().verify();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error.message, hint: explainMailError(error) };
  }
}

/**
 * Sends an email through SMTP. When SMTP is not configured and the app is NOT in production,
 * the message is printed to the server console instead, so development works without a mail account.
 */
async function sendEmail({ to, subject, text, html }) {
  if (!config.smtp.configured) {
    if (config.isProd) throw new ApiError(503, 'The email service is not configured. Please contact the administrator.');
    console.log(`\n========== DEV EMAIL (SMTP not configured) ==========\nTo: ${to}\nSubject: ${subject}\n\n${text}\n=====================================================\n`);
    return { delivered: false, devFallback: true };
  }
  try {
    await getTransporter().sendMail({ from: config.smtp.from, to, subject, text, html });
    return { delivered: true };
  } catch (error) {
    console.error(`Email delivery failed: ${error.message}\n  -> ${explainMailError(error)}`);
    throw new ApiError(502, 'We could not send the verification email. Please try again in a moment.');
  }
}

module.exports = { sendEmail, verifyMailConnection, explainMailError };

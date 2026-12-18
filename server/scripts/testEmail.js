'use strict';

/**
 * Sends one test email so you can check the Gmail settings before using the website.
 *   npm run test:email                 -> sends to SMTP_USER (yourself)
 *   npm run test:email -- someone@x.com -> sends to that address
 */
const { config } = require('../config/env');
const { verifyMailConnection } = require('../utils/sendEmail');
const nodemailer = require('nodemailer');

(async () => {
  if (!config.smtp.configured) {
    console.error('SMTP is not configured. Fill SMTP_HOST, SMTP_USER and SMTP_PASS in the .env file (see .env.example), then run this again.');
    process.exit(1);
  }
  const to = process.argv[2] || config.smtp.user;
  console.log(`Connecting to ${config.smtp.host}:${config.smtp.port} as ${config.smtp.user} ...`);

  const check = await verifyMailConnection();
  if (!check.ok) {
    console.error(`\nConnection FAILED: ${check.error}\n  -> ${check.hint}`);
    process.exit(1);
  }
  console.log('Connection and login OK. Sending a test email to ' + to + ' ...');

  const transporter = nodemailer.createTransport({
    host: config.smtp.host, port: config.smtp.port, secure: config.smtp.secure,
    auth: { user: config.smtp.user, pass: config.smtp.pass }
  });
  const info = await transporter.sendMail({
    from: config.smtp.from,
    to,
    subject: 'CleanCity test email',
    text: 'If you can read this, CleanCity can send verification codes. You can delete this message.'
  });
  console.log(`Sent! (id ${info.messageId}). Check the inbox of ${to} (and its Spam folder).`);
})().catch((error) => {
  console.error('Test email FAILED:', error.message);
  process.exit(1);
});

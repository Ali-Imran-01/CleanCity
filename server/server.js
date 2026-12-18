'use strict';

const { config, assertConfig } = require('./config/env');

try {
  assertConfig();
} catch (error) {
  console.error(`\n${error.message}\n`);
  process.exit(1);
}

const app = require('./app');
const { connectDB, disconnectDB } = require('./config/db');
const { ensureBootstrapAdmin } = require('./utils/bootstrapAdmin');
const { verifyMailConnection } = require('./utils/sendEmail');

async function start() {
  await connectDB();
  await ensureBootstrapAdmin();
  const server = app.listen(config.port, () => {
    console.log(`CleanCity API running at http://localhost:${config.port} (${config.nodeEnv})`);
    if (!config.smtp.configured) {
      console.warn('Email (SMTP) is not configured: verification codes are printed in this console (development only). Fill SMTP_* in .env to send real emails.');
    } else {
      verifyMailConnection().then((mail) => {
        if (mail.ok) console.log(`Email ready: codes will be sent from ${config.smtp.from} (admin OTP ${config.adminOtpRequired ? 'ON' : 'OFF'}, user email verification ${config.userOtpRequired ? 'ON' : 'OFF'}).`);
        else console.error(`Email is NOT working: ${mail.error}\n  -> ${mail.hint}`);
      });
    }
  });

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down...`);
    server.close(async () => {
      await disconnectDB().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((error) => {
  console.error('CleanCity could not start:', error.message);
  console.error('Is MongoDB running and is MONGODB_URI in .env correct?');
  process.exit(1);
});

process.on('unhandledRejection', (reason) => console.error('Unhandled promise rejection:', reason));

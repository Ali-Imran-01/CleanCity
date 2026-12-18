'use strict';

const User = require('../models/User');
const { ROLES } = require('../config/constants');
const { config } = require('../config/env');

/**
 * Optional convenience for local development: when ADMIN_EMAIL and ADMIN_PASSWORD are set in .env and
 * no administrator exists yet, one is created on start-up. Existing accounts are never promoted or changed.
 * (Without these variables, create the administrator on the /admin/setup page instead.)
 */
async function ensureBootstrapAdmin() {
  const { name, email, password } = config.adminBootstrap;
  if (!email || !password) return 'skipped';

  if (await User.exists({ role: ROLES.ADMIN })) return 'exists';

  if (await User.exists({ email })) {
    console.warn(`ADMIN_EMAIL (${email}) already belongs to a non-admin account, so no administrator was created. Use another email or the /admin/setup page.`);
    return 'conflict';
  }
  await User.create({ name, email, password, role: ROLES.ADMIN });
  console.log(`Initial administrator created: ${email}`);
  return 'created';
}

module.exports = { ensureBootstrapAdmin };

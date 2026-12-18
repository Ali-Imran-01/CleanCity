'use strict';

const crypto = require('crypto');

/** Example: CC-20261129-A1B2C3 */
function generateTrackingId(date = new Date()) {
  const day = date.toISOString().slice(0, 10).replace(/-/g, '');
  return `CC-${day}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

module.exports = { generateTrackingId };

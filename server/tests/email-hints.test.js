'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SMTP_HOST = 'smtp.gmail.com';
process.env.SMTP_USER = 'someone@gmail.com';
process.env.SMTP_PASS = 'abcd efgh ijkl mnop';
const { config } = require('../config/env');
const { explainMailError } = require('../utils/sendEmail');

test('Gmail app-password spaces are removed', () => {
  assert.equal(config.smtp.pass, 'abcdefghijklmnop');
  assert.equal(config.smtp.configured, true);
});

test('common Gmail failures get a clear hint', () => {
  assert.match(explainMailError({ responseCode: 534, message: '534-5.7.9 Application-specific password required' }), /App Password/);
  assert.match(explainMailError({ code: 'EAUTH', responseCode: 535, message: 'Invalid login: 535-5.7.8 Username and Password not accepted' }), /App Password|SMTP_PASS/);
  assert.match(explainMailError({ code: 'ETIMEDOUT', message: 'Connection timeout' }), /465/);
  assert.match(explainMailError({ responseCode: 550, message: '550 5.4.5 Daily user sending quota exceeded' }), /daily sending limit/);
});

'use strict';

const fs = require('fs');
const path = require('path');
const { config } = require('../config/env');

/** Deletes a file and ignores "already gone" errors. */
async function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Could not delete file:', error.message);
  }
}

/** Deletes an uploaded complaint image by its stored filename (path traversal safe). */
async function deleteUploadedImage(filename) {
  if (!filename) return;
  await safeUnlink(path.join(config.uploadDir, path.basename(String(filename))));
}

module.exports = { safeUnlink, deleteUploadedImage };

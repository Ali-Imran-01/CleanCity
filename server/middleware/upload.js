'use strict';

const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const { config } = require('../config/env');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { fileMatchesMime } = require('../utils/imageSignature');
const { safeUnlink } = require('../utils/fileCleanup');

const EXTENSIONS = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

fs.mkdirSync(config.uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, config.uploadDir),
  // Random, unguessable names: the original filename is never used on disk.
  filename: (req, file, cb) => cb(null, `${crypto.randomBytes(16).toString('hex')}${EXTENSIONS[file.mimetype]}`)
});

const upload = multer({
  storage,
  limits: { fileSize: config.maxImageBytes, files: 1, fields: 20 },
  fileFilter: (req, file, cb) => {
    if (!EXTENSIONS[file.mimetype]) return cb(new ApiError(400, 'Only JPG, PNG and WEBP images are allowed.'));
    return cb(null, true);
  }
});

/** Reads an optional multipart "image" field and the other form fields into req.body. */
const parseComplaintImage = upload.single('image');

/** Rejects files whose real content is not the image type that was declared. */
const verifyUploadedImage = asyncHandler(async (req, res, next) => {
  if (!req.file) return next();
  if (!(await fileMatchesMime(req.file.path, req.file.mimetype))) {
    await safeUnlink(req.file.path);
    req.file = undefined;
    throw new ApiError(400, 'The uploaded file is not a valid JPG, PNG or WEBP image.');
  }
  return next();
});

module.exports = { parseComplaintImage, verifyUploadedImage };

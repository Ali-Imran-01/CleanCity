'use strict';

const multer = require('multer');
const ApiError = require('../utils/ApiError');
const { safeUnlink } = require('../utils/fileCleanup');
const { config } = require('../config/env');

function notFound(req, res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
async function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  // Any failed request must not leave an orphaned upload on disk. Wait for the delete to finish BEFORE
  // answering, so the file is already gone when the client (or a test) sees the error response.
  if (req.file && req.file.path) await safeUnlink(req.file.path);

  let status = err.statusCode || err.status || 500;
  let message = err.message || 'Unexpected error.';
  let errors = err.errors;

  if (err.name === 'ValidationError' && err.errors) {
    status = 400;
    errors = Object.values(err.errors).map((item) => item.message);
    message = errors[0];
  } else if (err.name === 'CastError') {
    status = 400;
    message = 'Invalid identifier supplied.';
  } else if (err.code === 11000) {
    status = 409;
    message = 'A record with these details already exists.';
  } else if (err instanceof multer.MulterError) {
    status = 400;
    message = err.code === 'LIMIT_FILE_SIZE'
      ? `The image is too large. The maximum size is ${Math.round(config.maxImageBytes / 1024 / 1024)} MB.`
      : 'The image could not be uploaded. Send one JPG, PNG or WEBP file in the "image" field.';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'The request body is not valid JSON.';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'The request is too large.';
  } else if (!err.isOperational && status >= 500) {
    console.error('Unhandled error:', err);
    message = 'Something went wrong on our side. Please try again.';
  }

  const body = { success: false, message };
  if (Array.isArray(errors) && errors.length) body.errors = errors;
  if (!config.isProd && status >= 500 && err.stack) body.stack = err.stack;
  return res.status(status).json(body);
}

module.exports = { notFound, errorHandler };

'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { config } = require('./config/env');
const routes = require('./routes');
const { apiLimiter } = require('./middleware/rateLimiters');
const { sanitizeRequest } = require('./middleware/sanitize');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);

app.use(helmet({
  // Photos are loaded by the React app, which may run on another origin during development.
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  // OpenStreetMap's tile servers require a Referer header.
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'"],
      'img-src': ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org'],
      'connect-src': ["'self'"],
      'font-src': ["'self'", 'data:'],
      'object-src': ["'none'"],
      'frame-ancestors': ["'none'"],
      'upgrade-insecure-requests': null
    }
  }
}));

app.use(cors({
  origin: (origin, callback) => callback(null, !origin || config.clientOrigins.includes(origin)),
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '50kb' }));
app.use(express.urlencoded({ extended: false, limit: '50kb' }));
app.use(sanitizeRequest);

// Uploaded complaint photos (random file names, never executed, never listed).
app.use('/uploads', express.static(config.uploadDir, {
  dotfiles: 'deny',
  index: false,
  maxAge: '7d',
  setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff')
}));

app.use('/api', apiLimiter, routes);
app.use('/api', notFound);

// In production the built React app (client/dist) is served by this same server.
const indexHtml = path.join(config.clientDist, 'index.html');
if (fs.existsSync(indexHtml)) {
  app.use(express.static(config.clientDist, { index: false, maxAge: '1h' }));
  app.get(/^\/(?!api\/|uploads\/).*/, (req, res) => res.sendFile(indexHtml));
}

app.use(notFound);
app.use(errorHandler);

module.exports = app;

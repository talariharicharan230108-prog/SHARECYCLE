'use strict';

const cors = require('cors');
const config = require('./env');
const ApiError = require('../utils/ApiError');

/**
 * Strict CORS configuration.
 * Only origins explicitly listed in CORS_ORIGINS are permitted in browser contexts.
 * Requests with no Origin header (e.g., Postman, curl, server-to-server) are allowed.
 */
const corsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    if (config.corsOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new ApiError(403, `Origin ${origin} is not allowed by CORS policy`, 'CORS_DENIED'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  exposedHeaders: ['Content-Disposition', 'X-Request-Id', 'X-Total-Count'],
  maxAge: 600,
};

module.exports = cors(corsOptions);

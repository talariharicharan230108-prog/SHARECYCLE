'use strict';

const crypto = require('crypto');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const config = require('../config/env');
const logger = require('../config/logger');
const { ApiError } = require('../utils/helpers');

// ---- Strict CORS Policy ----
const corsMiddleware = cors({
  origin(origin, callback) {
    if (!origin || config.corsOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new ApiError(403, `Origin ${origin} is not allowed by CORS policy`, 'CORS_DENIED'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  exposedHeaders: ['Content-Disposition', 'X-Request-Id', 'X-Total-Count'],
  maxAge: 600,
});

// ---- Request Correlation ID + HTTP Logging ----
function requestLogger(req, res, next) {
  const incomingId = req.headers['x-request-id'];
  const requestId =
    typeof incomingId === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(incomingId)
      ? incomingId
      : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    logger.info('HTTP request completed', {
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      ip: req.ip,
      userId: req.auth?.userId || null,
    });
  });
  next();
}

// ---- NoSQL Operator, Prototype Pollution & Null-Byte Sanitizer ----
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeValue(value, meta) {
  if (typeof value === 'string') {
    if (value.includes('\0')) {
      meta.strippedCount += 1;
      return value.replace(/\0/g, '');
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, meta));
  }
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
        meta.strippedKeys.push(key);
        meta.strippedCount += 1;
        continue;
      }
      clean[key] = sanitizeValue(val, meta);
    }
    return clean;
  }
  return value;
}

function sanitizeRequest(req, _res, next) {
  const meta = { strippedCount: 0, strippedKeys: [] };
  if (req.body && typeof req.body === 'object') req.body = sanitizeValue(req.body, meta);
  if (req.query && typeof req.query === 'object') req.query = sanitizeValue(req.query, meta);
  if (req.params && typeof req.params === 'object') req.params = sanitizeValue(req.params, meta);

  if (meta.strippedCount > 0) {
    logger.warn('Sanitized potentially unsafe request payload', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      strippedKeys: meta.strippedKeys.slice(0, 10),
    });
  }
  next();
}

// ---- Rate Limiters ----
const commonLimitOpts = {
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => config.isTest,
  handler(_req, res) {
    res.status(429).json({
      success: false,
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please slow down and try again later.',
    });
  },
};

const apiLimiter = rateLimit({
  ...commonLimitOpts,
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
});

const authLimiter = rateLimit({
  ...commonLimitOpts,
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.authMaxRequests,
  handler(_req, res) {
    res.status(429).json({
      success: false,
      code: 'AUTH_RATE_LIMITED',
      message: 'Too many authentication attempts. Please wait before trying again.',
    });
  },
});

const uploadLimiter = rateLimit({
  ...commonLimitOpts,
  windowMs: 15 * 60 * 1000,
  max: 40,
});

module.exports = {
  corsMiddleware,
  requestLogger,
  sanitizeRequest,
  apiLimiter,
  authLimiter,
  uploadLimiter,
};

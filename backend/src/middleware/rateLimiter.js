'use strict';

const rateLimit = require('express-rate-limit');
const config = require('../config/env');

const commonOptions = {
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => config.isTest,
  handler(_req, res) {
    res.status(429).json({
      success: false,
      code: 'RATE_LIMITED',
      message: 'Too many requests from this IP. Please slow down and try again later.',
    });
  },
};

const apiLimiter = rateLimit({
  ...commonOptions,
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
});

const authLimiter = rateLimit({
  ...commonOptions,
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
  ...commonOptions,
  windowMs: 15 * 60 * 1000,
  max: 40,
});

module.exports = {
  apiLimiter,
  authLimiter,
  uploadLimiter,
};

'use strict';

const logger = require('../config/logger');

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively sanitizes incoming objects against:
 *  - NoSQL operator injection (keys starting with '$' or containing '.')
 *  - Prototype pollution (__proto__, constructor, prototype)
 *  - Null-byte injection ('\0') in strings
 */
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

  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body, meta);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeValue(req.query, meta);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeValue(req.params, meta);
  }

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

module.exports = sanitizeRequest;

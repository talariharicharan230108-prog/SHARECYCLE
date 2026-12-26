'use strict';

const { ApiError } = require('../utils/helpers');
const logger = require('../config/logger');
const config = require('../config/env');

function notFoundHandler(req, _res, next) {
  next(ApiError.notFound(`Endpoint not found: ${req.method} ${req.originalUrl}`, 'ROUTE_NOT_FOUND'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.message || 'An unexpected error occurred';
  let details = err.details || null;

  if (err.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_ID';
    message = `Invalid identifier format for field "${err.path}"`;
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    code = 'MONGOOSE_VALIDATION_ERROR';
    message = 'Database validation failed';
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err.code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE_RESOURCE';
    const fields = Object.keys(err.keyPattern || {});
    message = fields.length
      ? `A record with that ${fields.join(', ')} already exists.`
      : 'Duplicate resource conflict.';
  } else if (err.code === 'SQLITE_CONSTRAINT') {
    statusCode = 409;
    code = 'RELATIONAL_CONSTRAINT_ERROR';
    message = 'Relational database constraint violation (duplicate or invalid foreign key).';
  } else if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON payload in request body.';
  }

  if (statusCode >= 500) {
    logger.error('Unhandled server error', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      error: err,
    });
    if (config.isProduction) {
      message = 'Internal server error';
      details = null;
    }
  } else {
    logger.warn('Request failed', {
      requestId: req.requestId,
      statusCode,
      code,
      method: req.method,
      path: req.originalUrl,
      message,
    });
  }

  if (res.headersSent) return res.end();

  return res.status(statusCode).json({
    success: false,
    code,
    message,
    ...(details ? { details } : {}),
    requestId: req.requestId || null,
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};

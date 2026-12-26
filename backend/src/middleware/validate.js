'use strict';

const { validationResult } = require('express-validator');
const { ApiError } = require('../utils/helpers');

function handleValidationErrors(req, _res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const formatted = errors.array({ onlyFirstError: true }).map((err) => ({
      field: err.path || err.param || 'request',
      message: err.msg,
    }));
    return next(ApiError.badRequest('Validation failed', formatted, 'VALIDATION_ERROR'));
  }
  return next();
}

module.exports = handleValidationErrors;

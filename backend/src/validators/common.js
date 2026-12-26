'use strict';

const { param, query } = require('express-validator');

const validateObjectIdParam = (name = 'id') =>
  param(name).isMongoId().withMessage(`Invalid ${name} format`);

const validatePaginationQuery = [
  query('page')
    .optional()
    .isInt({ min: 1, max: 10000 })
    .withMessage('page must be a positive integer')
    .toInt(),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be an integer between 1 and 100')
    .toInt(),
];

module.exports = {
  validateObjectIdParam,
  validatePaginationQuery,
};

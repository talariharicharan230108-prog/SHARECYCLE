'use strict';

const { body } = require('express-validator');

const createBorrowRequestValidator = [
  body('itemId')
    .notEmpty()
    .withMessage('itemId is required')
    .isMongoId()
    .withMessage('Invalid itemId format'),
  body('startDate')
    .notEmpty()
    .withMessage('startDate is required')
    .isISO8601()
    .withMessage('startDate must be a valid ISO-8601 date'),
  body('endDate')
    .notEmpty()
    .withMessage('endDate is required')
    .isISO8601()
    .withMessage('endDate must be a valid ISO-8601 date'),
  body('message')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Message cannot exceed 500 characters'),
];

const decisionNoteValidator = [
  body('decisionNote')
    .optional()
    .trim()
    .isLength({ max: 400 })
    .withMessage('Decision note cannot exceed 400 characters'),
];

module.exports = {
  createBorrowRequestValidator,
  decisionNoteValidator,
};

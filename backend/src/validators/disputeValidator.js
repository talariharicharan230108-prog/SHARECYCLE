'use strict';

const { body } = require('express-validator');
const { DISPUTE_REASONS, DISPUTE_STATUS, DISPUTE_OUTCOMES, TRANSACTION_STATUS } = require('../constants');

const createDisputeValidator = [
  body('transactionId')
    .notEmpty()
    .withMessage('transactionId is required')
    .isMongoId()
    .withMessage('Invalid transactionId format'),
  body('reason')
    .notEmpty()
    .withMessage('reason is required')
    .isIn(DISPUTE_REASONS)
    .withMessage(`reason must be one of: ${DISPUTE_REASONS.join(', ')}`),
  body('description')
    .trim()
    .notEmpty()
    .withMessage('Description is required')
    .isLength({ min: 10, max: 1500 })
    .withMessage('Description must be between 10 and 1500 characters'),
];

const resolveDisputeValidator = [
  body('status')
    .optional()
    .isIn([DISPUTE_STATUS.UNDER_REVIEW, DISPUTE_STATUS.RESOLVED, DISPUTE_STATUS.DISMISSED])
    .withMessage('status must be UNDER_REVIEW, RESOLVED, or DISMISSED'),
  body('outcome')
    .optional()
    .isIn(Object.values(DISPUTE_OUTCOMES))
    .withMessage(`outcome must be one of: ${Object.values(DISPUTE_OUTCOMES).join(', ')}`),
  body('resolutionNotes')
    .trim()
    .notEmpty()
    .withMessage('resolutionNotes are required')
    .isLength({ min: 5, max: 1000 })
    .withMessage('resolutionNotes must be between 5 and 1000 characters'),
  body('transactionStatus')
    .optional()
    .isIn([TRANSACTION_STATUS.RETURNED, TRANSACTION_STATUS.OVERDUE, TRANSACTION_STATUS.CANCELLED])
    .withMessage('transactionStatus must be RETURNED, OVERDUE, or CANCELLED'),
];

module.exports = {
  createDisputeValidator,
  resolveDisputeValidator,
};

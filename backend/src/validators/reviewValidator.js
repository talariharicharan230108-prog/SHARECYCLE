'use strict';

const { body } = require('express-validator');

const createReviewValidator = [
  body('transactionId')
    .notEmpty()
    .withMessage('transactionId is required')
    .isMongoId()
    .withMessage('Invalid transactionId format'),
  body('rating')
    .notEmpty()
    .withMessage('rating is required')
    .isInt({ min: 1, max: 5 })
    .withMessage('Rating must be a whole number between 1 and 5')
    .toInt(),
  body('comment')
    .optional()
    .trim()
    .isLength({ max: 600 })
    .withMessage('Comment cannot exceed 600 characters'),
  body('reviewer').not().exists().withMessage('Reviewer is derived from the authenticated user'),
  body('reviewee').not().exists().withMessage('Reviewee is derived from the transaction'),
];

module.exports = {
  createReviewValidator,
};

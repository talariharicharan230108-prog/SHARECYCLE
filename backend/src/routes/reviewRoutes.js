'use strict';

const express = require('express');
const reviewController = require('../controllers/reviewController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { validateObjectIdParam, validatePaginationQuery } = require('../validators/common');
const { createReviewValidator } = require('../validators/reviewValidator');

const router = express.Router();

router.post('/', authenticate, createReviewValidator, validate, reviewController.createReview);
router.get(
  '/:userId',
  validateObjectIdParam('userId'),
  validatePaginationQuery,
  validate,
  reviewController.getReviewsForUser
);

module.exports = router;

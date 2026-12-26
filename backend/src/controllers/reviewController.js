'use strict';

const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/ApiResponse');
const reviewService = require('../services/reviewService');

const createReview = asyncHandler(async (req, res) => {
  const result = await reviewService.createReview(req.body, req.user, req);
  return ApiResponse.created(res, 'Review submitted successfully', result);
});

const getReviewsForUser = asyncHandler(async (req, res) => {
  const { reviews, pagination } = await reviewService.listReviewsForUser(req.params.userId, req.query);
  return ApiResponse.ok(res, 'User reviews retrieved', { reviews }, pagination);
});

module.exports = {
  createReview,
  getReviewsForUser,
};

'use strict';

/**
 * Wraps async Express route handlers so rejected promises automatically
 * forward to the centralized error-handling middleware.
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;

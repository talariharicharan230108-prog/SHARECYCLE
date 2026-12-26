'use strict';

const express = require('express');
const { ApiResponse, asyncHandler } = require('../utils/helpers');
const authService = require('../services/authService');
const { authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/security');
const validate = require('../middleware/validate');
const { registerValidator, loginValidator } = require('../validators');

const router = express.Router();

router.post(
  '/register',
  authLimiter,
  registerValidator,
  validate,
  asyncHandler(async (req, res) => {
    const result = await authService.registerStudent(req.body, req);
    return ApiResponse.created(res, 'Student account registered successfully', result);
  })
);

router.post(
  '/login',
  authLimiter,
  loginValidator,
  validate,
  asyncHandler(async (req, res) => {
    const result = await authService.loginUser(req.body, req);
    return ApiResponse.ok(res, 'Login successful', result);
  })
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    return ApiResponse.ok(res, 'Current user retrieved', { user: req.user.toJSON() });
  })
);

router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    await authService.logoutUser(req.user, req);
    return ApiResponse.ok(res, 'Logged out successfully. Existing tokens revoked.');
  })
);

module.exports = router;

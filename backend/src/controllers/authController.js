'use strict';

const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/ApiResponse');
const authService = require('../services/authService');

const register = asyncHandler(async (req, res) => {
  const result = await authService.registerStudent(req.body, req);
  return ApiResponse.created(res, 'Student account registered successfully', result);
});

const login = asyncHandler(async (req, res) => {
  const result = await authService.loginUser(req.body, req);
  return ApiResponse.ok(res, 'Login successful', result);
});

const getMe = asyncHandler(async (req, res) => {
  return ApiResponse.ok(res, 'Current user retrieved', { user: req.user.toJSON() });
});

const logout = asyncHandler(async (req, res) => {
  await authService.logoutUser(req.user, req);
  return ApiResponse.ok(res, 'Logged out successfully. Existing tokens have been revoked.');
});

module.exports = {
  register,
  login,
  getMe,
  logout,
};

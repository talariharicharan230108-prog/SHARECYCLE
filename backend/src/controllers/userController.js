'use strict';

const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/ApiResponse');
const userService = require('../services/userService');

const getProfile = asyncHandler(async (req, res) => {
  const result = await userService.getOwnProfile(req.user._id);
  return ApiResponse.ok(res, 'Profile retrieved successfully', result);
});

const updateProfile = asyncHandler(async (req, res) => {
  const user = await userService.updateOwnProfile(req.user._id, req.body, req);
  return ApiResponse.ok(res, 'Profile updated successfully', { user });
});

const getUserById = asyncHandler(async (req, res) => {
  const result = await userService.getPublicUserProfile(req.params.id);
  return ApiResponse.ok(res, 'User profile retrieved', result);
});

module.exports = {
  getProfile,
  updateProfile,
  getUserById,
};

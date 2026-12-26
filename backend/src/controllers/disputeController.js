'use strict';

const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/ApiResponse');
const disputeService = require('../services/disputeService');

const createDispute = asyncHandler(async (req, res) => {
  const dispute = await disputeService.createDispute(req.body, req.files || [], req.user, req);
  return ApiResponse.created(res, 'Dispute submitted for admin investigation', { dispute });
});

const listDisputes = asyncHandler(async (req, res) => {
  const { disputes, pagination } = await disputeService.listDisputes(req.user, req.query);
  return ApiResponse.ok(res, 'Disputes retrieved', { disputes }, pagination);
});

const resolveDispute = asyncHandler(async (req, res) => {
  const dispute = await disputeService.resolveDispute(req.params.id, req.body, req.user, req);
  return ApiResponse.ok(res, 'Dispute updated successfully', { dispute });
});

module.exports = {
  createDispute,
  listDisputes,
  resolveDispute,
};

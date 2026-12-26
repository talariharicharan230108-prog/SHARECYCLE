'use strict';

const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/ApiResponse');
const borrowService = require('../services/borrowService');

const createRequest = asyncHandler(async (req, res) => {
  const borrowRequest = await borrowService.createBorrowRequest(req.body, req.user, req);
  return ApiResponse.created(res, 'Borrowing request submitted', { borrowRequest });
});

const getSentRequests = asyncHandler(async (req, res) => {
  const { requests, pagination } = await borrowService.listSentRequests(req.user._id, req.query);
  return ApiResponse.ok(res, 'Sent borrowing requests retrieved', { requests }, pagination);
});

const getReceivedRequests = asyncHandler(async (req, res) => {
  const { requests, pagination } = await borrowService.listReceivedRequests(req.user._id, req.query);
  return ApiResponse.ok(res, 'Received borrowing requests retrieved', { requests }, pagination);
});

const approveRequest = asyncHandler(async (req, res) => {
  const result = await borrowService.approveBorrowRequest(req.params.id, req.body, req.user, req);
  return ApiResponse.ok(res, 'Borrowing request approved and transaction created', result);
});

const rejectRequest = asyncHandler(async (req, res) => {
  const borrowRequest = await borrowService.rejectBorrowRequest(req.params.id, req.body, req.user, req);
  return ApiResponse.ok(res, 'Borrowing request rejected', { borrowRequest });
});

const cancelRequest = asyncHandler(async (req, res) => {
  const borrowRequest = await borrowService.cancelBorrowRequest(req.params.id, req.body, req.user, req);
  return ApiResponse.ok(res, 'Borrowing request cancelled', { borrowRequest });
});

module.exports = {
  createRequest,
  getSentRequests,
  getReceivedRequests,
  approveRequest,
  rejectRequest,
  cancelRequest,
};

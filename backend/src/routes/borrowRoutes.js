'use strict';

const express = require('express');
const { ApiResponse, asyncHandler } = require('../utils/helpers');
const borrowService = require('../services/borrowService');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  validateObjectIdParam,
  validatePaginationQuery,
  createBorrowRequestValidator,
  decisionNoteValidator,
  approveBorrowRequestValidator,
} = require('../validators');

const router = express.Router();
router.use(authenticate);

router.post(
  '/',
  createBorrowRequestValidator,
  validate,
  asyncHandler(async (req, res) => {
    const borrowRequest = await borrowService.createBorrowRequest(req.body, req.user, req);
    return ApiResponse.created(res, 'Borrowing request submitted', { borrowRequest });
  })
);

router.get(
  '/sent',
  validatePaginationQuery,
  validate,
  asyncHandler(async (req, res) => {
    const { requests, pagination } = await borrowService.listRequests({ borrower: req.user._id }, req.query);
    return ApiResponse.ok(res, 'Sent borrowing requests retrieved', { requests }, pagination);
  })
);

router.get(
  '/received',
  validatePaginationQuery,
  validate,
  asyncHandler(async (req, res) => {
    const { requests, pagination } = await borrowService.listRequests({ owner: req.user._id }, req.query);
    return ApiResponse.ok(res, 'Received borrowing requests retrieved', { requests }, pagination);
  })
);

router.patch(
  '/:id/approve',
  validateObjectIdParam('id'),
  approveBorrowRequestValidator,
  validate,
  asyncHandler(async (req, res) => {
    const result = await borrowService.approveBorrowRequest(req.params.id, req.body, req.user, req);
    return ApiResponse.ok(res, 'Borrowing request approved and transaction created', result);
  })
);

router.patch(
  '/:id/reject',
  validateObjectIdParam('id'),
  decisionNoteValidator,
  validate,
  asyncHandler(async (req, res) => {
    const borrowRequest = await borrowService.rejectBorrowRequest(req.params.id, req.body, req.user, req);
    return ApiResponse.ok(res, 'Borrowing request rejected', { borrowRequest });
  })
);

router.patch(
  '/:id/cancel',
  validateObjectIdParam('id'),
  decisionNoteValidator,
  validate,
  asyncHandler(async (req, res) => {
    const borrowRequest = await borrowService.cancelBorrowRequest(req.params.id, req.body, req.user, req);
    return ApiResponse.ok(res, 'Borrowing request cancelled', { borrowRequest });
  })
);

module.exports = router;

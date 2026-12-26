'use strict';

const express = require('express');
const { ApiResponse, asyncHandler } = require('../utils/helpers');
const borrowService = require('../services/borrowService');
const { streamTransactionsCsv } = require('../services/reportService');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  validateObjectIdParam,
  validatePaginationQuery,
  handoverValidator,
  requestReturnValidator,
  confirmReturnValidator,
} = require('../validators');

const router = express.Router();
router.use(authenticate);

router.get(
  '/',
  validatePaginationQuery,
  validate,
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.role === 'borrower') filter.borrower = req.user._id;
    else if (req.query.role === 'owner') filter.owner = req.user._id;
    else filter.$or = [{ borrower: req.user._id }, { owner: req.user._id }];

    const { transactions, pagination } = await borrowService.listTransactions(filter, req.query);
    return ApiResponse.ok(res, 'Transactions retrieved', { transactions }, pagination);
  })
);

// Real streamed CSV export (declared before /:id)
router.get(
  '/export/csv',
  asyncHandler(async (req, res) => {
    const filter = { $or: [{ borrower: req.user._id }, { owner: req.user._id }] };
    await streamTransactionsCsv(req, res, filter, 'my-sharecycle-transactions.csv');
  })
);

router.get(
  '/:id',
  validateObjectIdParam('id'),
  validate,
  asyncHandler(async (req, res) => {
    const transaction = await borrowService.getTransactionById(req.params.id, req.user);
    return ApiResponse.ok(res, 'Transaction details retrieved', { transaction });
  })
);

router.patch(
  '/:id/hand-over',
  validateObjectIdParam('id'),
  handoverValidator,
  validate,
  asyncHandler(async (req, res) => {
    const transaction = await borrowService.handOverItem(req.params.id, req.body, req.user, req);
    return ApiResponse.ok(res, 'Item handover confirmed (BORROWED)', { transaction });
  })
);

router.patch(
  '/:id/request-return',
  validateObjectIdParam('id'),
  requestReturnValidator,
  validate,
  asyncHandler(async (req, res) => {
    const transaction = await borrowService.requestReturn(req.params.id, req.body, req.user, req);
    return ApiResponse.ok(res, 'Return request sent to item owner', { transaction });
  })
);

router.patch(
  '/:id/confirm-return',
  validateObjectIdParam('id'),
  confirmReturnValidator,
  validate,
  asyncHandler(async (req, res) => {
    const transaction = await borrowService.confirmReturn(req.params.id, req.body, req.user, req);
    return ApiResponse.ok(res, 'Return confirmed (RETURNED)', { transaction });
  })
);

router.patch(
  '/:id/cancel',
  validateObjectIdParam('id'),
  validate,
  asyncHandler(async (req, res) => {
    const transaction = await borrowService.cancelTransaction(req.params.id, req.body, req.user, req);
    return ApiResponse.ok(res, 'Transaction cancelled prior to handover', { transaction });
  })
);

module.exports = router;

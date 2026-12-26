'use strict';

const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/ApiResponse');
const transactionService = require('../services/transactionService');
const reportService = require('../services/reportService');

const listTransactions = asyncHandler(async (req, res) => {
  const { transactions, pagination } = await transactionService.listUserTransactions(req.user, req.query);
  return ApiResponse.ok(res, 'Transactions retrieved', { transactions }, pagination);
});

const getTransaction = asyncHandler(async (req, res) => {
  const transaction = await transactionService.getTransactionById(req.params.id, req.user);
  return ApiResponse.ok(res, 'Transaction details retrieved', { transaction });
});

const handOver = asyncHandler(async (req, res) => {
  const transaction = await transactionService.handOverItem(req.params.id, req.body, req.user, req);
  return ApiResponse.ok(res, 'Item handover confirmed. Status is now BORROWED.', { transaction });
});

const requestReturn = asyncHandler(async (req, res) => {
  const transaction = await transactionService.requestReturn(req.params.id, req.body, req.user, req);
  return ApiResponse.ok(res, 'Return request sent to item owner', { transaction });
});

const confirmReturn = asyncHandler(async (req, res) => {
  const transaction = await transactionService.confirmReturn(req.params.id, req.body, req.user, req);
  return ApiResponse.ok(res, 'Return confirmed. Trust score updated.', { transaction });
});

const cancelTransaction = asyncHandler(async (req, res) => {
  const transaction = await transactionService.cancelTransaction(req.params.id, req.body, req.user, req);
  return ApiResponse.ok(res, 'Transaction cancelled prior to handover', { transaction });
});

const exportMyTransactionsCsv = asyncHandler(async (req, res) => {
  const filter = { $or: [{ borrower: req.user._id }, { owner: req.user._id }] };
  await reportService.streamTransactionsCsv(req, res, filter, 'my-sharecycle-transactions.csv');
});

module.exports = {
  listTransactions,
  getTransaction,
  handOver,
  requestReturn,
  confirmReturn,
  cancelTransaction,
  exportMyTransactionsCsv,
};

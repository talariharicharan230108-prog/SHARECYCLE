'use strict';

const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/ApiResponse');
const adminService = require('../services/adminService');
const userService = require('../services/userService');
const disputeService = require('../services/disputeService');
const overdueService = require('../services/overdueService');
const reportService = require('../services/reportService');

const getDashboard = asyncHandler(async (_req, res) => {
  const stats = await adminService.getDashboardStats();
  return ApiResponse.ok(res, 'Admin dashboard statistics retrieved', stats);
});

const getUsers = asyncHandler(async (req, res) => {
  const { users, pagination } = await adminService.listUsers(req.query);
  return ApiResponse.ok(res, 'Users retrieved', { users }, pagination);
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await userService.updateAccountStatus(req.params.id, req.body, req);
  return ApiResponse.ok(res, 'User account status updated', { user });
});

const getTransactions = asyncHandler(async (req, res) => {
  const { transactions, pagination } = await adminService.listAllTransactions(req.query);
  return ApiResponse.ok(res, 'Transactions retrieved', { transactions }, pagination);
});

const getDisputes = asyncHandler(async (req, res) => {
  const { disputes, pagination } = await disputeService.listDisputes(req.user, req.query);
  return ApiResponse.ok(res, 'Disputes retrieved', { disputes }, pagination);
});

const getAuditLogs = asyncHandler(async (req, res) => {
  const { logs, pagination } = await adminService.listAuditLogs(req.query);
  return ApiResponse.ok(res, 'Audit logs retrieved', { logs }, pagination);
});

const triggerOverdueScan = asyncHandler(async (_req, res) => {
  const result = await overdueService.runOverdueScan();
  return ApiResponse.ok(res, 'Overdue scan completed', result);
});

const exportTransactionsCsv = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  await reportService.streamTransactionsCsv(req, res, filter, 'sharecycle-all-transactions.csv');
});

const exportTransactionsNdjson = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  await reportService.streamTransactionsNdjson(req, res, filter, 'sharecycle-all-transactions.ndjson');
});

const exportAuditLogsCsv = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.action) filter.action = req.query.action;
  await reportService.streamAuditLogsCsv(req, res, filter, 'sharecycle-audit-logs.csv');
});

module.exports = {
  getDashboard,
  getUsers,
  updateUserStatus,
  getTransactions,
  getDisputes,
  getAuditLogs,
  triggerOverdueScan,
  exportTransactionsCsv,
  exportTransactionsNdjson,
  exportAuditLogsCsv,
};

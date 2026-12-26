'use strict';

const express = require('express');
const { User, Item, BorrowRequest, Transaction, AuditLog } = require('../models');
const sqlite = require('../database/sqlite');
const {
  ApiResponse,
  asyncHandler,
  escapeRegex,
  parsePagination,
  buildPaginationMeta,
} = require('../utils/helpers');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { updateAccountStatus } = require('../services/authService');
const { listTransactions } = require('../services/borrowService');
const { streamTransactionsCsv } = require('../services/reportService');
const { ROLES, ACCOUNT_STATUS, TRANSACTION_STATUS, BORROW_REQUEST_STATUS } = require('../constants');
const {
  validateObjectIdParam,
  validatePaginationQuery,
  updateAccountStatusValidator,
} = require('../validators');

const router = express.Router();
router.use(authenticate, authorizeRoles(ROLES.ADMIN));

router.get(
  '/dashboard',
  asyncHandler(async (_req, res) => {
    const [totalUsers, activeUsers, totalItems, availableItems, pendingRequests, txnRows, instCounts] =
      await Promise.all([
        User.countDocuments(),
        User.countDocuments({ accountStatus: ACCOUNT_STATUS.ACTIVE }),
        Item.countDocuments({ deletedAt: null }),
        Item.countDocuments({ deletedAt: null, isAvailable: true }),
        BorrowRequest.countDocuments({ status: BORROW_REQUEST_STATUS.PENDING }),
        Transaction.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
        Promise.all([
          sqlite.get('SELECT COUNT(*) AS count FROM institutions;'),
          sqlite.get('SELECT COUNT(*) AS count FROM departments;'),
          sqlite.get("SELECT COUNT(*) AS count FROM student_verifications WHERE verification_status = 'VERIFIED';"),
        ]),
      ]);

    const txnMap = Object.fromEntries(txnRows.map((r) => [r._id, r.count]));
    return ApiResponse.ok(res, 'Admin dashboard statistics retrieved', {
      users: { total: totalUsers, active: activeUsers },
      items: { total: totalItems, available: availableItems },
      requests: { pending: pendingRequests },
      transactions: {
        approved: txnMap[TRANSACTION_STATUS.APPROVED] || 0,
        borrowed: txnMap[TRANSACTION_STATUS.BORROWED] || 0,
        returnRequested: txnMap[TRANSACTION_STATUS.RETURN_REQUESTED] || 0,
        returned: txnMap[TRANSACTION_STATUS.RETURNED] || 0,
        cancelled: txnMap[TRANSACTION_STATUS.CANCELLED] || 0,
      },
      registry: {
        institutions: instCounts[0]?.count || 0,
        departments: instCounts[1]?.count || 0,
        verifiedRecords: instCounts[2]?.count || 0,
      },
    });
  })
);

router.get(
  '/users',
  validatePaginationQuery,
  validate,
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query, { page: 1, limit: 20, maxLimit: 100 });
    const filter = {};
    if (req.query.role) filter.role = req.query.role;
    if (req.query.accountStatus) filter.accountStatus = req.query.accountStatus;
    if (req.query.search?.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ fullName: regex }, { email: regex }, { studentRollNumber: regex }];
    }
    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    return ApiResponse.ok(res, 'Users retrieved', { users }, buildPaginationMeta(total, page, limit));
  })
);

router.patch(
  '/users/:id/status',
  validateObjectIdParam('id'),
  updateAccountStatusValidator,
  validate,
  asyncHandler(async (req, res) => {
    const user = await updateAccountStatus(req.params.id, req.body, req);
    return ApiResponse.ok(res, 'User account status updated', { user });
  })
);

router.get(
  '/transactions',
  validatePaginationQuery,
  validate,
  asyncHandler(async (req, res) => {
    const { transactions, pagination } = await listTransactions({}, req.query);
    return ApiResponse.ok(res, 'Transactions retrieved', { transactions }, pagination);
  })
);

router.get(
  '/audit-logs',
  validatePaginationQuery,
  validate,
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query, { page: 1, limit: 30, maxLimit: 100 });
    const filter = {};
    if (req.query.action) filter.action = req.query.action;
    if (req.query.resourceType) filter.resourceType = req.query.resourceType;
    const [logs, total] = await Promise.all([
      AuditLog.find(filter).populate('actor', 'fullName email role').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AuditLog.countDocuments(filter),
    ]);
    return ApiResponse.ok(res, 'Audit logs retrieved', { logs }, buildPaginationMeta(total, page, limit));
  })
);

// Real O(1) streamed CSV export of all transactions
router.get(
  '/reports/transactions.csv',
  asyncHandler(async (req, res) => {
    const filter = req.query.status ? { status: req.query.status } : {};
    await streamTransactionsCsv(req, res, filter, 'sharecycle-all-transactions.csv');
  })
);

module.exports = router;

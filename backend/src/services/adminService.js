'use strict';

const {
  User,
  Item,
  BorrowRequest,
  Transaction,
  Dispute,
  Review,
  AuditLog,
} = require('../models');
const sqlite = require('../database/sqlite');
const { escapeRegex, parsePagination, buildPaginationMeta } = require('../utils/queryUtils');
const {
  ACCOUNT_STATUS,
  TRANSACTION_STATUS,
  DISPUTE_STATUS,
  BORROW_REQUEST_STATUS,
} = require('../constants');

async function getDashboardStats() {
  const [
    totalUsers,
    activeUsers,
    suspendedUsers,
    totalItems,
    availableItems,
    pendingRequests,
    transactionsByStatus,
    openDisputes,
    totalReviews,
    itemsByCategory,
    instCounts,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ accountStatus: ACCOUNT_STATUS.ACTIVE }),
    User.countDocuments({ accountStatus: ACCOUNT_STATUS.SUSPENDED }),
    Item.countDocuments({ deletedAt: null }),
    Item.countDocuments({ deletedAt: null, isAvailable: true }),
    BorrowRequest.countDocuments({ status: BORROW_REQUEST_STATUS.PENDING }),
    Transaction.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Dispute.countDocuments({ status: { $in: [DISPUTE_STATUS.OPEN, DISPUTE_STATUS.UNDER_REVIEW] } }),
    Review.countDocuments(),
    Item.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Promise.all([
      sqlite.get('SELECT COUNT(*) AS count FROM institutions;'),
      sqlite.get('SELECT COUNT(*) AS count FROM departments;'),
      sqlite.get("SELECT COUNT(*) AS count FROM student_verifications WHERE verification_status = 'VERIFIED';"),
    ]),
  ]);

  const txnMap = {};
  for (const row of transactionsByStatus) {
    txnMap[row._id] = row.count;
  }

  return {
    users: {
      total: totalUsers,
      active: activeUsers,
      suspended: suspendedUsers,
    },
    items: {
      total: totalItems,
      available: availableItems,
      byCategory: itemsByCategory.map((c) => ({ category: c._id, count: c.count })),
    },
    requests: {
      pending: pendingRequests,
    },
    transactions: {
      approved: txnMap[TRANSACTION_STATUS.APPROVED] || 0,
      borrowed: txnMap[TRANSACTION_STATUS.BORROWED] || 0,
      returnRequested: txnMap[TRANSACTION_STATUS.RETURN_REQUESTED] || 0,
      returned: txnMap[TRANSACTION_STATUS.RETURNED] || 0,
      overdue: txnMap[TRANSACTION_STATUS.OVERDUE] || 0,
      disputed: txnMap[TRANSACTION_STATUS.DISPUTED] || 0,
      cancelled: txnMap[TRANSACTION_STATUS.CANCELLED] || 0,
    },
    disputes: {
      open: openDisputes,
    },
    reviews: {
      total: totalReviews,
    },
    registry: {
      institutions: instCounts[0]?.count || 0,
      departments: instCounts[1]?.count || 0,
      verifiedRecords: instCounts[2]?.count || 0,
    },
  };
}

async function listUsers(query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = {};

  if (query.role) filter.role = query.role;
  if (query.accountStatus) filter.accountStatus = query.accountStatus;
  if (query.institutionCode) filter.institutionCode = String(query.institutionCode).toUpperCase();
  if (query.search && query.search.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), 'i');
    filter.$or = [{ fullName: regex }, { email: regex }, { studentRollNumber: regex }];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return { users, pagination: buildPaginationMeta(total, page, limit) };
}

async function listAllTransactions(query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.wasOverdue === 'true') filter.wasOverdue = true;

  const [transactions, total] = await Promise.all([
    Transaction.find(filter)
      .populate('item', 'title category condition')
      .populate('owner', 'fullName email institutionCode')
      .populate('borrower', 'fullName email institutionCode')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Transaction.countDocuments(filter),
  ]);

  return { transactions, pagination: buildPaginationMeta(total, page, limit) };
}

async function listAuditLogs(query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 30, maxLimit: 100 });
  const filter = {};

  if (query.action) filter.action = query.action;
  if (query.resourceType) filter.resourceType = query.resourceType;
  if (query.actorRole) filter.actorRole = query.actorRole;

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('actor', 'fullName email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return { logs, pagination: buildPaginationMeta(total, page, limit) };
}

module.exports = {
  getDashboardStats,
  listUsers,
  listAllTransactions,
  listAuditLogs,
};

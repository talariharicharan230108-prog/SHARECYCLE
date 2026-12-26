'use strict';

const { Transaction, Item } = require('../models');
const ApiError = require('../utils/ApiError');
const { parsePagination, buildPaginationMeta } = require('../utils/queryUtils');
const { validateTransactionTransition } = require('../constants/transitions');
const { getTransactionActorRoles, assertParticipantOrAdmin } = require('../middleware/ownership');
const { syncItemAvailability } = require('./itemService');
const { recalculateTrustScore } = require('./trustService');
const { createNotification } = require('./notificationService');
const { logAudit } = require('./auditService');
const {
  TRANSACTION_STATUS,
  NOTIFICATION_TYPES,
  AUDIT_ACTIONS,
  ROLES,
} = require('../constants');

async function listUserTransactions(user, query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 15, maxLimit: 50 });

  const filter = {};
  if (query.role === 'borrower') {
    filter.borrower = user._id;
  } else if (query.role === 'owner') {
    filter.owner = user._id;
  } else {
    filter.$or = [{ borrower: user._id }, { owner: user._id }];
  }

  if (query.status) {
    filter.status = query.status;
  }

  const [transactions, total] = await Promise.all([
    Transaction.find(filter)
      .populate('item', 'title category condition images pickupLocation')
      .populate('owner', 'fullName email institutionCode departmentCode trustScore')
      .populate('borrower', 'fullName email institutionCode departmentCode trustScore')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Transaction.countDocuments(filter),
  ]);

  return { transactions, pagination: buildPaginationMeta(total, page, limit) };
}

async function getTransactionById(transactionId, user) {
  const transaction = await Transaction.findById(transactionId)
    .populate('item', 'title description category condition images pickupLocation status')
    .populate('owner', 'fullName email institutionCode departmentCode trustScore')
    .populate('borrower', 'fullName email institutionCode departmentCode trustScore')
    .populate('borrowRequest', 'message decisionNote startDate endDate')
    .populate('history.changedBy', 'fullName role')
    .lean();

  if (!transaction) throw ApiError.notFound('Transaction not found');

  assertParticipantOrAdmin(
    transaction.owner?._id || transaction.owner,
    transaction.borrower?._id || transaction.borrower,
    user,
    'You are not a participant in this transaction'
  );

  return transaction;
}

async function handOverItem(transactionId, { conditionAtHandover, handoverNotes = '' }, user, req = null) {
  const transaction = await Transaction.findById(transactionId).populate('item', 'title');
  if (!transaction) throw ApiError.notFound('Transaction not found');

  const actorRoles = getTransactionActorRoles(transaction, user);
  const check = validateTransactionTransition(transaction.status, TRANSACTION_STATUS.BORROWED, actorRoles);
  if (!check.allowed) {
    throw check.code === 'FORBIDDEN_TRANSITION'
      ? ApiError.forbidden(check.reason, check.code)
      : ApiError.conflict(check.reason, check.code);
  }

  const now = new Date();
  transaction.status = TRANSACTION_STATUS.BORROWED;
  transaction.handedOverAt = now;
  transaction.conditionAtHandover = conditionAtHandover;
  transaction.handoverNotes = handoverNotes;
  transaction.history.push({
    status: TRANSACTION_STATUS.BORROWED,
    changedBy: user._id,
    actorRole: 'OWNER',
    note: handoverNotes || `Item handed over in ${conditionAtHandover} condition`,
    changedAt: now,
  });

  await transaction.save();
  await syncItemAvailability(transaction.item._id || transaction.item);

  await Promise.all([
    createNotification({
      recipient: transaction.borrower,
      type: NOTIFICATION_TYPES.HANDOVER_CONFIRMED,
      title: 'Item Handover Confirmed',
      message: `"${transaction.item?.title || 'Item'}" has been marked as borrowed. Expected return: ${transaction.expectedReturnDate.toDateString()}.`,
      resourceType: 'TRANSACTION',
      resourceId: transaction._id,
    }),
    logAudit({
      actor: user._id,
      actorRole: user.role,
      action: AUDIT_ACTIONS.TRANSACTION_HANDOVER,
      resourceType: 'TRANSACTION',
      resourceId: transaction._id,
      metadata: { conditionAtHandover },
      req,
    }),
  ]);

  return transaction;
}

async function requestReturn(transactionId, { returnNotes = '' }, user, req = null) {
  const transaction = await Transaction.findById(transactionId).populate('item', 'title');
  if (!transaction) throw ApiError.notFound('Transaction not found');

  const actorRoles = getTransactionActorRoles(transaction, user);
  const check = validateTransactionTransition(
    transaction.status,
    TRANSACTION_STATUS.RETURN_REQUESTED,
    actorRoles
  );
  if (!check.allowed) {
    throw check.code === 'FORBIDDEN_TRANSITION'
      ? ApiError.forbidden(check.reason, check.code)
      : ApiError.conflict(check.reason, check.code);
  }

  const now = new Date();
  transaction.status = TRANSACTION_STATUS.RETURN_REQUESTED;
  transaction.returnRequestedAt = now;
  if (returnNotes) transaction.returnNotes = returnNotes;
  transaction.history.push({
    status: TRANSACTION_STATUS.RETURN_REQUESTED,
    changedBy: user._id,
    actorRole: 'BORROWER',
    note: returnNotes || 'Borrower requested return confirmation',
    changedAt: now,
  });

  await transaction.save();

  await Promise.all([
    createNotification({
      recipient: transaction.owner,
      type: NOTIFICATION_TYPES.RETURN_REQUESTED,
      title: 'Return Confirmation Requested',
      message: `${user.fullName} requested return confirmation for "${transaction.item?.title || 'item'}".`,
      resourceType: 'TRANSACTION',
      resourceId: transaction._id,
    }),
    logAudit({
      actor: user._id,
      actorRole: user.role,
      action: AUDIT_ACTIONS.TRANSACTION_RETURN_REQUESTED,
      resourceType: 'TRANSACTION',
      resourceId: transaction._id,
      req,
    }),
  ]);

  return transaction;
}

async function confirmReturn(transactionId, { conditionAtReturn, returnNotes = '' }, user, req = null) {
  const transaction = await Transaction.findById(transactionId).populate('item', 'title');
  if (!transaction) throw ApiError.notFound('Transaction not found');

  const actorRoles = getTransactionActorRoles(transaction, user);
  const check = validateTransactionTransition(
    transaction.status,
    TRANSACTION_STATUS.RETURNED,
    actorRoles
  );
  if (!check.allowed) {
    throw check.code === 'FORBIDDEN_TRANSITION'
      ? ApiError.forbidden(check.reason, check.code)
      : ApiError.conflict(check.reason, check.code);
  }

  const now = new Date();
  const lateReturn = now > transaction.expectedReturnDate;
  if (lateReturn) {
    transaction.wasOverdue = true;
  }

  transaction.status = TRANSACTION_STATUS.RETURNED;
  transaction.actualReturnDate = now;
  transaction.conditionAtReturn = conditionAtReturn;
  if (returnNotes) transaction.returnNotes = returnNotes;
  transaction.history.push({
    status: TRANSACTION_STATUS.RETURNED,
    changedBy: user._id,
    actorRole: user.role === ROLES.ADMIN ? 'ADMIN' : 'OWNER',
    note: returnNotes || `Return confirmed in ${conditionAtReturn} condition${lateReturn ? ' (returned late)' : ' (on time)'}`,
    changedAt: now,
  });

  await transaction.save();

  // Increment completed borrow count and update item availability
  await Item.updateOne(
    { _id: transaction.item._id || transaction.item },
    { $inc: { borrowCount: 1 }, $set: { condition: conditionAtReturn } }
  );
  await syncItemAvailability(transaction.item._id || transaction.item);

  // Recalculate borrower trust score server-side
  await recalculateTrustScore(transaction.borrower);

  await Promise.all([
    createNotification({
      recipient: transaction.borrower,
      type: NOTIFICATION_TYPES.RETURN_CONFIRMED,
      title: 'Return Confirmed',
      message: `Return of "${transaction.item?.title || 'item'}" has been confirmed. You can now leave a review!`,
      resourceType: 'TRANSACTION',
      resourceId: transaction._id,
    }),
    logAudit({
      actor: user._id,
      actorRole: user.role,
      action: AUDIT_ACTIONS.TRANSACTION_RETURN_CONFIRMED,
      resourceType: 'TRANSACTION',
      resourceId: transaction._id,
      metadata: { conditionAtReturn, lateReturn },
      req,
    }),
  ]);

  return transaction;
}

async function cancelTransaction(transactionId, { note = '' } = {}, user, req = null) {
  const transaction = await Transaction.findById(transactionId).populate('item', 'title');
  if (!transaction) throw ApiError.notFound('Transaction not found');

  const actorRoles = getTransactionActorRoles(transaction, user);
  const check = validateTransactionTransition(
    transaction.status,
    TRANSACTION_STATUS.CANCELLED,
    actorRoles
  );
  if (!check.allowed) {
    throw check.code === 'FORBIDDEN_TRANSITION'
      ? ApiError.forbidden(check.reason, check.code)
      : ApiError.conflict(check.reason, check.code);
  }

  const now = new Date();
  transaction.status = TRANSACTION_STATUS.CANCELLED;
  transaction.history.push({
    status: TRANSACTION_STATUS.CANCELLED,
    changedBy: user._id,
    actorRole: user.role === ROLES.ADMIN ? 'ADMIN' : actorRoles[0] || 'STUDENT',
    note: note || 'Cancelled prior to item handover',
    changedAt: now,
  });

  await transaction.save();
  await syncItemAvailability(transaction.item._id || transaction.item);

  const recipient =
    String(user._id) === String(transaction.borrower) ? transaction.owner : transaction.borrower;

  await Promise.all([
    createNotification({
      recipient,
      type: NOTIFICATION_TYPES.BORROW_REQUEST_CANCELLED,
      title: 'Approved Booking Cancelled',
      message: `The approved booking for "${transaction.item?.title || 'item'}" was cancelled prior to handover.`,
      resourceType: 'TRANSACTION',
      resourceId: transaction._id,
    }),
    logAudit({
      actor: user._id,
      actorRole: user.role,
      action: AUDIT_ACTIONS.TRANSACTION_CANCELLED,
      resourceType: 'TRANSACTION',
      resourceId: transaction._id,
      metadata: { note },
      req,
    }),
  ]);

  return transaction;
}

module.exports = {
  listUserTransactions,
  getTransactionById,
  handOverItem,
  requestReturn,
  confirmReturn,
  cancelTransaction,
};

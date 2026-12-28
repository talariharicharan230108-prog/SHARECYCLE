'use strict';

const mongoose = require('mongoose');
const { BorrowRequest, Item, Transaction } = require('../models');
const { isTransactionSupported } = require('../database/mongo');
const {
  ApiError,
  parseDate,
  diffInDays,
  startOfDayUTC,
  endOfDayUTC,
  parsePagination,
  buildPaginationMeta,
} = require('../utils/helpers');
const { getActorRoles, assertParticipantOrAdmin } = require('../middleware/auth');
const { logAudit } = require('./auditService');
const { syncItemAvailability } = require('./itemService');
const {
  BORROW_REQUEST_STATUS,
  TRANSACTION_STATUS,
  ACTIVE_RESERVATION_STATUSES,
  ITEM_STATUS,
  AUDIT_ACTIONS,
  ROLES,
  validateBorrowRequestTransition,
  validateTransactionTransition,
} = require('../constants');

const LOCK_TIMEOUT_MS = 30 * 1000;

async function findOverlappingTransaction(itemId, startDate, endDate, session = null) {
  return Transaction.findOne(
    {
      item: itemId,
      status: { $in: ACTIVE_RESERVATION_STATUSES },
      startDate: { $lte: endDate },
      expectedReturnDate: { $gte: startDate },
    },
    null,
    session ? { session } : {}
  ).lean();
}

async function acquireItemLock(itemId) {
  const staleBefore = new Date(Date.now() - LOCK_TIMEOUT_MS);
  const locked = await Item.findOneAndUpdate(
    {
      _id: itemId,
      deletedAt: null,
      $or: [{ isBookingLocked: { $ne: true } }, { bookingLockedAt: { $lt: staleBefore } }],
    },
    { $set: { isBookingLocked: true, bookingLockedAt: new Date() } },
    { new: true }
  );
  if (!locked) {
    throw ApiError.conflict('Another booking action is in progress for this item. Retry shortly.', 'BOOKING_CONTENTION');
  }
}

async function releaseItemLock(itemId) {
  await Item.updateOne({ _id: itemId }, { $set: { isBookingLocked: false, bookingLockedAt: null } });
}

// ---- Borrow Requests ----

async function createBorrowRequest(payload, borrower, req = null) {
  const { itemId, message = '' } = payload;
  const startRaw = parseDate(payload.startDate);
  const endRaw = parseDate(payload.endDate);
  if (!startRaw || !endRaw) throw ApiError.badRequest('Invalid startDate or endDate');

  const startDate = startOfDayUTC(startRaw);
  const endDate = endOfDayUTC(endRaw);
  if (startDate < startOfDayUTC(new Date())) {
    throw ApiError.badRequest('Start date cannot be in the past', null, 'INVALID_START_DATE');
  }
  if (endDate <= startDate) {
    throw ApiError.badRequest('End date must be after start date', null, 'INVALID_DATE_RANGE');
  }

  const item = await Item.findOne({ _id: itemId, deletedAt: null });
  if (!item) throw ApiError.notFound('Item not found');
  if (String(item.owner) === String(borrower._id)) {
    throw ApiError.badRequest('You cannot request to borrow your own item', null, 'SELF_BORROW_FORBIDDEN');
  }
  if (item.status === ITEM_STATUS.UNAVAILABLE || item.status === ITEM_STATUS.ARCHIVED) {
    throw ApiError.conflict('This item is currently unavailable for borrowing', 'ITEM_UNAVAILABLE');
  }

  const durationDays = diffInDays(startDate, endDate);
  if (durationDays > item.maxBorrowDays) {
    throw ApiError.badRequest(`Requested duration (${durationDays} days) exceeds limit of ${item.maxBorrowDays} days.`);
  }

  const duplicatePending = await BorrowRequest.exists({
    item: item._id,
    borrower: borrower._id,
    status: BORROW_REQUEST_STATUS.PENDING,
  });
  if (duplicatePending) {
    throw ApiError.conflict('You already have a pending request for this item.', 'DUPLICATE_REQUEST');
  }

  if (await findOverlappingTransaction(item._id, startDate, endDate)) {
    throw ApiError.conflict('Selected dates overlap with an existing reservation.', 'DATE_OVERLAP');
  }

  const request = await BorrowRequest.create({
    item: item._id,
    owner: item.owner,
    borrower: borrower._id,
    startDate,
    endDate,
    message,
    status: BORROW_REQUEST_STATUS.PENDING,
  });

  await logAudit({
    actor: borrower._id,
    actorRole: borrower.role,
    action: AUDIT_ACTIONS.BORROW_REQUEST_CREATED,
    resourceType: 'BORROW_REQUEST',
    resourceId: request._id,
    metadata: { itemId: String(item._id), startDate, endDate },
    req,
  });

  return request.populate([
    { path: 'item', select: 'title category condition images status isAvailable maxBorrowDays' },
    { path: 'owner', select: 'fullName institutionCode departmentCode' },
    { path: 'borrower', select: 'fullName institutionCode departmentCode' },
  ]);
}

async function listRequests(filter, query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 15, maxLimit: 50 });
  if (query.status) filter.status = query.status;

  const [rawRequests, total] = await Promise.all([
    BorrowRequest.find(filter)
      .select('+ownerContactPhone')
      .populate('item', 'title category condition images status isAvailable pickupLocation')
      .populate('owner', 'fullName email institutionCode departmentCode')
      .populate('borrower', 'fullName email institutionCode departmentCode isInstitutionVerified')
      .populate('transaction', 'status startDate expectedReturnDate')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    BorrowRequest.countDocuments(filter),
  ]);

  // Privacy: only expose the owner's contact number on approved requests
  const requests = rawRequests.map((r) => {
    if (r.status !== BORROW_REQUEST_STATUS.APPROVED) {
      delete r.ownerContactPhone;
    }
    return r;
  });

  return { requests, pagination: buildPaginationMeta(total, page, limit) };
}

async function executeApprovalCore(requestId, decisionNote, ownerPhone, user, session = null) {
  const opts = session ? { session } : {};
  const request = await BorrowRequest.findById(requestId, null, opts);
  if (!request) throw ApiError.notFound('Borrowing request not found');

  const check = validateBorrowRequestTransition(
    request.status,
    BORROW_REQUEST_STATUS.APPROVED,
    getActorRoles(request, user)
  );
  if (!check.allowed) {
    throw check.code === 'FORBIDDEN_TRANSITION'
      ? ApiError.forbidden(check.reason, check.code)
      : ApiError.conflict(check.reason, check.code);
  }

  const item = await Item.findOne({ _id: request.item, deletedAt: null }, null, opts);
  if (!item) throw ApiError.notFound('Associated item no longer exists');
  if (item.status === ITEM_STATUS.UNAVAILABLE || item.status === ITEM_STATUS.ARCHIVED) {
    throw ApiError.conflict('Item is unavailable or archived.');
  }

  if (await findOverlappingTransaction(item._id, request.startDate, request.endDate, session)) {
    throw ApiError.conflict('Dates overlap with an already-approved reservation.', 'DATE_OVERLAP');
  }

  const updatedRequest = await BorrowRequest.findOneAndUpdate(
    { _id: request._id, status: BORROW_REQUEST_STATUS.PENDING },
    {
      $set: {
        status: BORROW_REQUEST_STATUS.APPROVED,
        decisionNote: decisionNote || '',
        ownerContactPhone: ownerPhone || null,
        decidedAt: new Date(),
        decidedBy: user._id,
      },
    },
    { new: true, ...(session ? { session } : {}) }
  );
  if (!updatedRequest) throw ApiError.conflict('Request was already processed.', 'REQUEST_ALREADY_PROCESSED');

  let transaction;
  try {
    const [createdTxn] = await Transaction.create(
      [
        {
          borrowRequest: updatedRequest._id,
          item: item._id,
          owner: updatedRequest.owner,
          borrower: updatedRequest.borrower,
          startDate: updatedRequest.startDate,
          expectedReturnDate: updatedRequest.endDate,
          ownerContactPhone: ownerPhone || null,
          status: TRANSACTION_STATUS.APPROVED,
          history: [
            {
              status: TRANSACTION_STATUS.APPROVED,
              changedBy: user._id,
              actorRole: 'OWNER',
              note: decisionNote || 'Borrowing request approved',
              changedAt: new Date(),
            },
          ],
        },
      ],
      opts
    );
    transaction = createdTxn;
  } catch (err) {
    if (!session) {
      await BorrowRequest.updateOne(
        { _id: updatedRequest._id },
        { $set: { status: BORROW_REQUEST_STATUS.PENDING, ownerContactPhone: null, decidedAt: null, decidedBy: null } }
      );
    }
    throw err;
  }

  updatedRequest.transaction = transaction._id;
  await updatedRequest.save(opts);

  // Auto-reject overlapping pending requests
  const conflicts = await BorrowRequest.updateMany(
    {
      _id: { $ne: updatedRequest._id },
      item: item._id,
      status: BORROW_REQUEST_STATUS.PENDING,
      startDate: { $lte: updatedRequest.endDate },
      endDate: { $gte: updatedRequest.startDate },
    },
    {
      $set: {
        status: BORROW_REQUEST_STATUS.REJECTED,
        decisionNote: 'Auto-rejected due to overlapping approved booking.',
        decidedAt: new Date(),
        decidedBy: user._id,
      },
    },
    opts
  );

  await syncItemAvailability(item._id, session);
  return {
    request: updatedRequest,
    transaction,
    itemId: item._id,
    autoRejectedConflicts: conflicts.modifiedCount || 0,
  };
}

async function approveBorrowRequest(requestId, { decisionNote = '', ownerPhone = null } = {}, user, req = null) {
  let result;
  let concurrencyStrategy = 'ATOMIC_LOCK_FALLBACK';

  if (isTransactionSupported()) {
    concurrencyStrategy = 'MONGODB_TRANSACTION';
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        result = await executeApprovalCore(requestId, decisionNote, ownerPhone, user, session);
      });
    } finally {
      await session.endSession();
    }
  } else {
    const targetReq = await BorrowRequest.findById(requestId).select('item').lean();
    if (!targetReq) throw ApiError.notFound('Borrowing request not found');
    await acquireItemLock(targetReq.item);
    try {
      result = await executeApprovalCore(requestId, decisionNote, ownerPhone, user, null);
    } finally {
      await releaseItemLock(targetReq.item);
    }
  }

  await logAudit({
    actor: user._id,
    actorRole: user.role,
    action: AUDIT_ACTIONS.BORROW_REQUEST_APPROVED,
    resourceType: 'BORROW_REQUEST',
    resourceId: result.request._id,
    metadata: {
      transactionId: String(result.transaction._id),
      itemId: String(result.itemId),
      autoRejectedConflicts: result.autoRejectedConflicts,
      ownerContactShared: Boolean(ownerPhone),
      concurrencyStrategy,
    },
    req,
  });

  return {
    request: result.request,
    transaction: result.transaction,
    autoRejectedConflicts: result.autoRejectedConflicts,
    concurrencyStrategy,
  };
}

async function transitionPendingRequest(requestId, nextStatus, decisionNote, user, req) {
  const request = await BorrowRequest.findById(requestId);
  if (!request) throw ApiError.notFound('Borrowing request not found');

  const check = validateBorrowRequestTransition(request.status, nextStatus, getActorRoles(request, user));
  if (!check.allowed) {
    throw check.code === 'FORBIDDEN_TRANSITION'
      ? ApiError.forbidden(check.reason, check.code)
      : ApiError.conflict(check.reason, check.code);
  }

  const updated = await BorrowRequest.findOneAndUpdate(
    { _id: request._id, status: BORROW_REQUEST_STATUS.PENDING },
    { $set: { status: nextStatus, decisionNote: decisionNote || '', decidedAt: new Date(), decidedBy: user._id } },
    { new: true }
  );
  if (!updated) throw ApiError.conflict('Request was already processed.');

  await logAudit({
    actor: user._id,
    actorRole: user.role,
    action:
      nextStatus === BORROW_REQUEST_STATUS.REJECTED
        ? AUDIT_ACTIONS.BORROW_REQUEST_REJECTED
        : AUDIT_ACTIONS.BORROW_REQUEST_CANCELLED,
    resourceType: 'BORROW_REQUEST',
    resourceId: request._id,
    req,
  });

  return updated;
}

const rejectBorrowRequest = (id, { decisionNote = '' } = {}, user, req = null) =>
  transitionPendingRequest(id, BORROW_REQUEST_STATUS.REJECTED, decisionNote, user, req);

const cancelBorrowRequest = (id, { decisionNote = '' } = {}, user, req = null) =>
  transitionPendingRequest(id, BORROW_REQUEST_STATUS.CANCELLED, decisionNote || 'Cancelled by borrower', user, req);

// ---- Transactions ----

async function listTransactions(filter, query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 15, maxLimit: 100 });
  if (query.status) filter.status = query.status;

  const [rawTransactions, total] = await Promise.all([
    Transaction.find(filter)
      .select('+ownerContactPhone')
      .populate('item', 'title category condition images pickupLocation')
      .populate('owner', 'fullName email institutionCode departmentCode')
      .populate('borrower', 'fullName email institutionCode departmentCode')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Transaction.countDocuments(filter),
  ]);

  // Privacy: only expose the owner's contact number while the transaction is active
  const transactions = rawTransactions.map((t) => {
    if (!ACTIVE_RESERVATION_STATUSES.includes(t.status)) {
      delete t.ownerContactPhone;
    }
    return t;
  });

  return { transactions, pagination: buildPaginationMeta(total, page, limit) };
}

async function getTransactionById(transactionId, user) {
  const transaction = await Transaction.findById(transactionId)
    .select('+ownerContactPhone')
    .populate('item', 'title description category condition images pickupLocation status')
    .populate('owner', 'fullName email institutionCode departmentCode')
    .populate('borrower', 'fullName email institutionCode departmentCode')
    .populate('borrowRequest', 'message decisionNote startDate endDate')
    .populate('history.changedBy', 'fullName role')
    .lean();
  if (!transaction) throw ApiError.notFound('Transaction not found');

  assertParticipantOrAdmin(transaction.owner?._id || transaction.owner, transaction.borrower?._id || transaction.borrower, user);
  if (!ACTIVE_RESERVATION_STATUSES.includes(transaction.status)) {
    delete transaction.ownerContactPhone;
  }
  return transaction;
}

function assertTransactionTransition(transaction, nextStatus, user) {
  const actorRoles = getActorRoles(transaction, user);
  const check = validateTransactionTransition(transaction.status, nextStatus, actorRoles);
  if (!check.allowed) {
    throw check.code === 'FORBIDDEN_TRANSITION'
      ? ApiError.forbidden(check.reason, check.code)
      : ApiError.conflict(check.reason, check.code);
  }
  return actorRoles;
}

async function handOverItem(transactionId, { conditionAtHandover, handoverNotes = '' }, user, req = null) {
  const txn = await Transaction.findById(transactionId);
  if (!txn) throw ApiError.notFound('Transaction not found');
  assertTransactionTransition(txn, TRANSACTION_STATUS.BORROWED, user);

  const now = new Date();
  txn.status = TRANSACTION_STATUS.BORROWED;
  txn.handedOverAt = now;
  txn.conditionAtHandover = conditionAtHandover;
  txn.handoverNotes = handoverNotes;
  txn.history.push({
    status: TRANSACTION_STATUS.BORROWED,
    changedBy: user._id,
    actorRole: 'OWNER',
    note: handoverNotes || `Handed over in ${conditionAtHandover} condition`,
    changedAt: now,
  });

  await txn.save();
  await syncItemAvailability(txn.item);
  await logAudit({
    actor: user._id,
    actorRole: user.role,
    action: AUDIT_ACTIONS.TRANSACTION_HANDOVER,
    resourceType: 'TRANSACTION',
    resourceId: txn._id,
    metadata: { conditionAtHandover },
    req,
  });
  return txn;
}

async function requestReturn(transactionId, { returnNotes = '' }, user, req = null) {
  const txn = await Transaction.findById(transactionId);
  if (!txn) throw ApiError.notFound('Transaction not found');
  assertTransactionTransition(txn, TRANSACTION_STATUS.RETURN_REQUESTED, user);

  const now = new Date();
  txn.status = TRANSACTION_STATUS.RETURN_REQUESTED;
  txn.returnRequestedAt = now;
  if (returnNotes) txn.returnNotes = returnNotes;
  txn.history.push({
    status: TRANSACTION_STATUS.RETURN_REQUESTED,
    changedBy: user._id,
    actorRole: 'BORROWER',
    note: returnNotes || 'Borrower requested return confirmation',
    changedAt: now,
  });

  await txn.save();
  await logAudit({
    actor: user._id,
    actorRole: user.role,
    action: AUDIT_ACTIONS.TRANSACTION_RETURN_REQUESTED,
    resourceType: 'TRANSACTION',
    resourceId: txn._id,
    req,
  });
  return txn;
}

async function confirmReturn(transactionId, { conditionAtReturn, returnNotes = '' }, user, req = null) {
  const txn = await Transaction.findById(transactionId);
  if (!txn) throw ApiError.notFound('Transaction not found');
  assertTransactionTransition(txn, TRANSACTION_STATUS.RETURNED, user);

  const now = new Date();
  const isLateReturn = now > txn.expectedReturnDate;
  txn.status = TRANSACTION_STATUS.RETURNED;
  txn.actualReturnDate = now;
  txn.isLateReturn = isLateReturn;
  txn.conditionAtReturn = conditionAtReturn;
  if (returnNotes) txn.returnNotes = returnNotes;
  txn.history.push({
    status: TRANSACTION_STATUS.RETURNED,
    changedBy: user._id,
    actorRole: user.role === ROLES.ADMIN ? 'ADMIN' : 'OWNER',
    note: returnNotes || `Returned in ${conditionAtReturn} condition${isLateReturn ? ' (late)' : ' (on time)'}`,
    changedAt: now,
  });

  await txn.save();
  await Item.updateOne({ _id: txn.item }, { $inc: { borrowCount: 1 }, $set: { condition: conditionAtReturn } });
  await syncItemAvailability(txn.item);

  await logAudit({
    actor: user._id,
    actorRole: user.role,
    action: AUDIT_ACTIONS.TRANSACTION_RETURN_CONFIRMED,
    resourceType: 'TRANSACTION',
    resourceId: txn._id,
    metadata: { conditionAtReturn, isLateReturn },
    req,
  });
  return txn;
}

async function cancelTransaction(transactionId, { note = '' } = {}, user, req = null) {
  const txn = await Transaction.findById(transactionId);
  if (!txn) throw ApiError.notFound('Transaction not found');
  const actorRoles = assertTransactionTransition(txn, TRANSACTION_STATUS.CANCELLED, user);

  const now = new Date();
  txn.status = TRANSACTION_STATUS.CANCELLED;
  txn.history.push({
    status: TRANSACTION_STATUS.CANCELLED,
    changedBy: user._id,
    actorRole: user.role === ROLES.ADMIN ? 'ADMIN' : actorRoles[0] || 'STUDENT',
    note: note || 'Cancelled prior to handover',
    changedAt: now,
  });

  await txn.save();
  await syncItemAvailability(txn.item);

  await logAudit({
    actor: user._id,
    actorRole: user.role,
    action: AUDIT_ACTIONS.TRANSACTION_CANCELLED,
    resourceType: 'TRANSACTION',
    resourceId: txn._id,
    metadata: { note },
    req,
  });
  return txn;
}

module.exports = {
  createBorrowRequest,
  listRequests,
  approveBorrowRequest,
  rejectBorrowRequest,
  cancelBorrowRequest,
  listTransactions,
  getTransactionById,
  handOverItem,
  requestReturn,
  confirmReturn,
  cancelTransaction,
};

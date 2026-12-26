'use strict';

const { Dispute, Transaction } = require('../models');
const ApiError = require('../utils/ApiError');
const { safeUnlinkMany } = require('../utils/fileUtils');
const { parsePagination, buildPaginationMeta } = require('../utils/queryUtils');
const { validateTransactionTransition } = require('../constants/transitions');
const { getTransactionActorRoles } = require('../middleware/ownership');
const { syncItemAvailability } = require('./itemService');
const { recalculateTrustScore } = require('./trustService');
const { createManyNotifications } = require('./notificationService');
const { logAudit } = require('./auditService');
const {
  TRANSACTION_STATUS,
  DISPUTE_STATUS,
  DISPUTE_OUTCOMES,
  NOTIFICATION_TYPES,
  AUDIT_ACTIONS,
  ROLES,
} = require('../constants');

function buildEvidenceDocs(files = []) {
  return files.map((file) => ({
    filename: file.filename,
    originalName: String(file.originalname || 'evidence').slice(0, 200),
    mimeType: file.verifiedMimeType || file.mimetype,
    sizeBytes: file.size,
    url: `/api/files/disputes/${file.filename}`,
  }));
}

async function createDispute({ transactionId, reason, description }, files, user, req = null) {
  const transaction = await Transaction.findById(transactionId).populate('item', 'title');
  if (!transaction) {
    if (files?.length) await safeUnlinkMany(files);
    throw ApiError.notFound('Transaction not found');
  }

  const userId = String(user._id);
  const ownerId = String(transaction.owner);
  const borrowerId = String(transaction.borrower);
  const isOwner = userId === ownerId;
  const isBorrower = userId === borrowerId;

  if (!isOwner && !isBorrower && user.role !== ROLES.ADMIN) {
    if (files?.length) await safeUnlinkMany(files);
    throw ApiError.forbidden('Only participants of this transaction can open a dispute.');
  }

  const allowedPreviousStates = [
    TRANSACTION_STATUS.BORROWED,
    TRANSACTION_STATUS.OVERDUE,
    TRANSACTION_STATUS.RETURN_REQUESTED,
    TRANSACTION_STATUS.RETURNED,
  ];
  if (!allowedPreviousStates.includes(transaction.status)) {
    if (files?.length) await safeUnlinkMany(files);
    throw ApiError.conflict(
      `Disputes cannot be opened while a transaction is in ${transaction.status} status.`
    );
  }

  const existingOpen = await Dispute.exists({
    transaction: transaction._id,
    status: { $in: [DISPUTE_STATUS.OPEN, DISPUTE_STATUS.UNDER_REVIEW] },
  });
  if (existingOpen) {
    if (files?.length) await safeUnlinkMany(files);
    throw ApiError.conflict('An active dispute already exists for this transaction.');
  }

  const respondentId = isOwner ? borrowerId : ownerId;
  const previousTransactionStatus = transaction.status;

  const dispute = await Dispute.create({
    transaction: transaction._id,
    item: transaction.item._id || transaction.item,
    reporter: user._id,
    respondent: respondentId,
    reason,
    description,
    evidenceImages: buildEvidenceDocs(files),
    status: DISPUTE_STATUS.OPEN,
    previousTransactionStatus,
    resolutionHistory: [
      {
        status: DISPUTE_STATUS.OPEN,
        outcome: DISPUTE_OUTCOMES.NONE,
        note: `Dispute opened (${reason})`,
        actor: user._id,
        timestamp: new Date(),
      },
    ],
  });

  // Transition active transactions into DISPUTED state
  if (transaction.status !== TRANSACTION_STATUS.RETURNED) {
    const actorRoles = getTransactionActorRoles(transaction, user);
    const check = validateTransactionTransition(
      transaction.status,
      TRANSACTION_STATUS.DISPUTED,
      actorRoles
    );
    if (check.allowed) {
      transaction.status = TRANSACTION_STATUS.DISPUTED;
      transaction.history.push({
        status: TRANSACTION_STATUS.DISPUTED,
        changedBy: user._id,
        actorRole: user.role === ROLES.ADMIN ? 'ADMIN' : isOwner ? 'OWNER' : 'BORROWER',
        note: `Dispute opened: ${reason}`,
        changedAt: new Date(),
      });
      await transaction.save();
    }
  }

  await Promise.all([
    createManyNotifications([
      {
        recipient: respondentId,
        type: NOTIFICATION_TYPES.DISPUTE_OPENED,
        title: 'Dispute Opened',
        message: `A dispute (${reason}) was filed regarding "${transaction.item?.title || 'item'}". An admin will review it.`,
        resourceType: 'DISPUTE',
        resourceId: dispute._id,
      },
    ]),
    logAudit({
      actor: user._id,
      actorRole: user.role,
      action: AUDIT_ACTIONS.DISPUTE_CREATED,
      resourceType: 'DISPUTE',
      resourceId: dispute._id,
      metadata: {
        transactionId: String(transaction._id),
        reason,
        evidenceCount: dispute.evidenceImages.length,
      },
      req,
    }),
  ]);

  return dispute.populate([
    { path: 'item', select: 'title category condition' },
    { path: 'reporter', select: 'fullName institutionCode' },
    { path: 'respondent', select: 'fullName institutionCode' },
  ]);
}

async function listDisputes(user, query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 15, maxLimit: 50 });

  const filter = {};
  if (user.role !== ROLES.ADMIN) {
    filter.$or = [{ reporter: user._id }, { respondent: user._id }];
  }
  if (query.status) {
    filter.status = query.status;
  }

  const [disputes, total] = await Promise.all([
    Dispute.find(filter)
      .populate('item', 'title category condition')
      .populate('reporter', 'fullName email institutionCode trustScore')
      .populate('respondent', 'fullName email institutionCode trustScore')
      .populate('transaction', 'status startDate expectedReturnDate actualReturnDate')
      .populate('resolvedBy', 'fullName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Dispute.countDocuments(filter),
  ]);

  return { disputes, pagination: buildPaginationMeta(total, page, limit) };
}

async function resolveDispute(disputeId, payload, adminUser, req = null) {
  const {
    status = DISPUTE_STATUS.RESOLVED,
    outcome = DISPUTE_OUTCOMES.MUTUAL_RESOLUTION,
    resolutionNotes,
    transactionStatus = TRANSACTION_STATUS.RETURNED,
  } = payload;

  const dispute = await Dispute.findById(disputeId).populate('item', 'title');
  if (!dispute) throw ApiError.notFound('Dispute not found');

  if ([DISPUTE_STATUS.RESOLVED, DISPUTE_STATUS.DISMISSED].includes(dispute.status)) {
    throw ApiError.conflict('This dispute has already been closed.');
  }

  const transaction = await Transaction.findById(dispute.transaction);
  const now = new Date();

  dispute.status = status;
  dispute.resolutionNotes = resolutionNotes;
  dispute.resolutionHistory.push({
    status,
    outcome: status === DISPUTE_STATUS.UNDER_REVIEW ? DISPUTE_OUTCOMES.NONE : outcome,
    note: resolutionNotes,
    actor: adminUser._id,
    timestamp: now,
  });

  if ([DISPUTE_STATUS.RESOLVED, DISPUTE_STATUS.DISMISSED].includes(status)) {
    dispute.outcome = outcome;
    dispute.resolvedBy = adminUser._id;
    dispute.resolvedAt = now;

    if (outcome === DISPUTE_OUTCOMES.UPHELD_AGAINST_BORROWER && transaction) {
      dispute.faultUser = transaction.borrower;
    } else if (outcome === DISPUTE_OUTCOMES.UPHELD_AGAINST_OWNER && transaction) {
      dispute.faultUser = transaction.owner;
    } else {
      dispute.faultUser = null;
    }

    if (transaction && transaction.status === TRANSACTION_STATUS.DISPUTED) {
      const check = validateTransactionTransition(
        transaction.status,
        transactionStatus,
        ['ADMIN']
      );
      if (check.allowed) {
        transaction.status = transactionStatus;
        if (transactionStatus === TRANSACTION_STATUS.RETURNED && !transaction.actualReturnDate) {
          transaction.actualReturnDate = now;
        }
        transaction.history.push({
          status: transactionStatus,
          changedBy: adminUser._id,
          actorRole: 'ADMIN',
          note: `Dispute ${status.toLowerCase()} (${outcome}): ${resolutionNotes}`,
          changedAt: now,
        });
        await transaction.save();
        await syncItemAvailability(transaction.item);
      }
    }
  }

  await dispute.save();

  // Recalculate trust scores for faulted user or both participants after resolution
  if (dispute.faultUser) {
    await recalculateTrustScore(dispute.faultUser);
  } else if (transaction && [DISPUTE_STATUS.RESOLVED, DISPUTE_STATUS.DISMISSED].includes(status)) {
    await recalculateTrustScore(transaction.borrower);
  }

  const notifType =
    status === DISPUTE_STATUS.UNDER_REVIEW
      ? NOTIFICATION_TYPES.DISPUTE_UPDATED
      : NOTIFICATION_TYPES.DISPUTE_RESOLVED;

  await Promise.all([
    createManyNotifications([
      {
        recipient: dispute.reporter,
        type: notifType,
        title: `Dispute ${status.replace('_', ' ')}`,
        message: `Admin update for "${dispute.item?.title || 'item'}": ${resolutionNotes}`,
        resourceType: 'DISPUTE',
        resourceId: dispute._id,
      },
      {
        recipient: dispute.respondent,
        type: notifType,
        title: `Dispute ${status.replace('_', ' ')}`,
        message: `Admin update for "${dispute.item?.title || 'item'}": ${resolutionNotes}`,
        resourceType: 'DISPUTE',
        resourceId: dispute._id,
      },
    ]),
    logAudit({
      actor: adminUser._id,
      actorRole: adminUser.role,
      action:
        status === DISPUTE_STATUS.UNDER_REVIEW
          ? AUDIT_ACTIONS.DISPUTE_STATUS_UPDATED
          : AUDIT_ACTIONS.DISPUTE_RESOLVED,
      resourceType: 'DISPUTE',
      resourceId: dispute._id,
      metadata: {
        status,
        outcome: dispute.outcome,
        faultUser: dispute.faultUser ? String(dispute.faultUser) : null,
      },
      req,
    }),
  ]);

  return dispute;
}

module.exports = {
  createDispute,
  listDisputes,
  resolveDispute,
};

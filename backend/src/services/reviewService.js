'use strict';

const { Review, Transaction } = require('../models');
const ApiError = require('../utils/ApiError');
const { parsePagination, buildPaginationMeta } = require('../utils/queryUtils');
const { recalculateTrustScore } = require('./trustService');
const { createNotification } = require('./notificationService');
const { logAudit } = require('./auditService');
const {
  TRANSACTION_STATUS,
  NOTIFICATION_TYPES,
  AUDIT_ACTIONS,
} = require('../constants');

async function createReview({ transactionId, rating, comment = '' }, reviewer, req = null) {
  const transaction = await Transaction.findById(transactionId).populate('item', 'title');
  if (!transaction) {
    throw ApiError.notFound('Transaction not found');
  }

  if (transaction.status !== TRANSACTION_STATUS.RETURNED) {
    throw ApiError.conflict(
      'Reviews can only be submitted after the item has been returned.',
      'TRANSACTION_NOT_COMPLETED'
    );
  }

  const reviewerId = String(reviewer._id);
  const ownerId = String(transaction.owner);
  const borrowerId = String(transaction.borrower);

  let reviewerRole;
  let revieweeId;

  if (reviewerId === borrowerId) {
    reviewerRole = 'BORROWER';
    revieweeId = ownerId;
  } else if (reviewerId === ownerId) {
    reviewerRole = 'OWNER';
    revieweeId = borrowerId;
  } else {
    throw ApiError.forbidden(
      'Only participants of this transaction can submit a review.',
      'NOT_TRANSACTION_PARTICIPANT'
    );
  }

  const duplicate = await Review.exists({ transaction: transaction._id, reviewer: reviewer._id });
  if (duplicate) {
    throw ApiError.conflict('You have already reviewed this transaction.', 'DUPLICATE_REVIEW');
  }

  const review = await Review.create({
    transaction: transaction._id,
    item: transaction.item._id || transaction.item,
    reviewer: reviewer._id,
    reviewee: revieweeId,
    reviewerRole,
    rating,
    comment,
  });

  // Recompute reviewee's trust score from authoritative records
  const updatedTrust = await recalculateTrustScore(revieweeId);

  await Promise.all([
    createNotification({
      recipient: revieweeId,
      type: NOTIFICATION_TYPES.REVIEW_RECEIVED,
      title: 'New Review Received',
      message: `${reviewer.fullName} rated your transaction for "${transaction.item?.title || 'item'}" ${rating}/5 stars.`,
      resourceType: 'REVIEW',
      resourceId: review._id,
    }),
    logAudit({
      actor: reviewer._id,
      actorRole: reviewer.role,
      action: AUDIT_ACTIONS.REVIEW_CREATED,
      resourceType: 'REVIEW',
      resourceId: review._id,
      metadata: { transactionId: String(transaction._id), revieweeId, rating },
      req,
    }),
  ]);

  return {
    review: await review.populate([
      { path: 'reviewer', select: 'fullName institutionCode departmentCode' },
      { path: 'item', select: 'title category' },
    ]),
    revieweeTrustScore: updatedTrust.trustScore,
  };
}

async function listReviewsForUser(userId, query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 15, maxLimit: 50 });

  const [reviews, total] = await Promise.all([
    Review.find({ reviewee: userId })
      .populate('reviewer', 'fullName institutionCode departmentCode trustScore')
      .populate('item', 'title category')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Review.countDocuments({ reviewee: userId }),
  ]);

  return {
    reviews,
    pagination: buildPaginationMeta(total, page, limit),
  };
}

module.exports = {
  createReview,
  listReviewsForUser,
};

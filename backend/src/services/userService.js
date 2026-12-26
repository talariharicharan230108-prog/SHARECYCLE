'use strict';

const { User, Item, BorrowRequest, Transaction, Review } = require('../models');
const ApiError = require('../utils/ApiError');
const { logAudit } = require('./auditService');
const { createNotification } = require('./notificationService');
const {
  AUDIT_ACTIONS,
  BORROW_REQUEST_STATUS,
  TRANSACTION_STATUS,
  NOTIFICATION_TYPES,
  ROLES,
} = require('../constants');

async function getOwnProfile(userId) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');

  const [listedItemsCount, activeBorrowingsCount, pendingReceivedCount, pendingSentCount, completedTransactionsCount] =
    await Promise.all([
      Item.countDocuments({ owner: userId, deletedAt: null }),
      Transaction.countDocuments({
        borrower: userId,
        status: { $in: [TRANSACTION_STATUS.APPROVED, TRANSACTION_STATUS.BORROWED, TRANSACTION_STATUS.RETURN_REQUESTED, TRANSACTION_STATUS.OVERDUE] },
      }),
      BorrowRequest.countDocuments({ owner: userId, status: BORROW_REQUEST_STATUS.PENDING }),
      BorrowRequest.countDocuments({ borrower: userId, status: BORROW_REQUEST_STATUS.PENDING }),
      Transaction.countDocuments({
        $or: [{ borrower: userId }, { owner: userId }],
        status: TRANSACTION_STATUS.RETURNED,
      }),
    ]);

  return {
    user: user.toJSON(),
    stats: {
      listedItems: listedItemsCount,
      activeBorrowings: activeBorrowingsCount,
      pendingRequestsReceived: pendingReceivedCount,
      pendingRequestsSent: pendingSentCount,
      completedTransactions: completedTransactionsCount,
    },
  };
}

async function updateOwnProfile(userId, payload, req = null) {
  const allowedFields = ['fullName', 'phone', 'bio', 'yearOfStudy', 'departmentCode', 'studentRollNumber'];
  const updates = {};

  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(payload, field)) {
      updates[field] = payload[field];
    }
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { $set: updates },
    { new: true, runValidators: true }
  );

  if (!user) throw ApiError.notFound('User not found');

  await logAudit({
    actor: userId,
    actorRole: user.role,
    action: AUDIT_ACTIONS.USER_PROFILE_UPDATED,
    resourceType: 'USER',
    resourceId: userId,
    metadata: { updatedFields: Object.keys(updates) },
    req,
  });

  return user.toJSON();
}

async function getPublicUserProfile(targetUserId) {
  const user = await User.findById(targetUserId);
  if (!user) throw ApiError.notFound('User not found');

  const [activeItems, recentReviews] = await Promise.all([
    Item.find({ owner: targetUserId, deletedAt: null })
      .select('title category condition images status isAvailable createdAt')
      .sort({ createdAt: -1 })
      .limit(12)
      .lean(),
    Review.find({ reviewee: targetUserId })
      .populate('reviewer', 'fullName trustScore')
      .populate('item', 'title category')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
  ]);

  return {
    user: user.toPublicProfile(),
    listedItems: activeItems,
    recentReviews,
  };
}

async function updateAccountStatus(targetUserId, { accountStatus, reason = '' }, req = null) {
  const targetUser = await User.findById(targetUserId).select('+tokenVersion');
  if (!targetUser) throw ApiError.notFound('User not found');

  if (targetUser.role === ROLES.ADMIN && String(targetUser._id) !== String(req?.user?._id)) {
    throw ApiError.forbidden('Cannot modify another administrator account status');
  }

  const previousStatus = targetUser.accountStatus;
  targetUser.accountStatus = accountStatus;
  // Invalidate active sessions whenever an account is suspended or deactivated
  if (accountStatus !== 'ACTIVE') {
    targetUser.tokenVersion = (targetUser.tokenVersion || 0) + 1;
  }
  await targetUser.save();

  await Promise.all([
    logAudit({
      action: AUDIT_ACTIONS.USER_STATUS_UPDATED,
      resourceType: 'USER',
      resourceId: targetUser._id,
      metadata: { previousStatus, nextStatus: accountStatus, reason },
      req,
    }),
    createNotification({
      recipient: targetUser._id,
      type: NOTIFICATION_TYPES.ACCOUNT_STATUS_CHANGED,
      title: `Account status updated to ${accountStatus}`,
      message: reason || `An administrator changed your account status from ${previousStatus} to ${accountStatus}.`,
      resourceType: 'USER',
      resourceId: targetUser._id,
    }),
  ]);

  return targetUser.toJSON();
}

module.exports = {
  getOwnProfile,
  updateOwnProfile,
  getPublicUserProfile,
  updateAccountStatus,
};

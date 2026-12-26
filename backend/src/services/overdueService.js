'use strict';

const { Transaction } = require('../models');
const config = require('../config/env');
const logger = require('../config/logger');
const { createManyNotifications } = require('./notificationService');
const { recalculateTrustScore } = require('./trustService');
const { logAudit } = require('./auditService');
const {
  TRANSACTION_STATUS,
  NOTIFICATION_TYPES,
  AUDIT_ACTIONS,
} = require('../constants');

/**
 * Idempotent overdue detection and upcoming-return reminder scanner.
 * Designed to be executed on a background schedule (independent of user traffic)
 * as well as invoked directly by integration tests or admin triggers.
 */
async function runOverdueScan(referenceTime = new Date()) {
  const now = referenceTime instanceof Date ? referenceTime : new Date(referenceTime);

  // 1. Find BORROWED transactions whose expectedReturnDate has passed
  const candidates = await Transaction.find({
    status: TRANSACTION_STATUS.BORROWED,
    expectedReturnDate: { $lt: now },
  })
    .populate('item', 'title')
    .lean();

  let markedOverdueCount = 0;
  const affectedBorrowers = new Set();
  const notificationsToSend = [];

  for (const candidate of candidates) {
    // Atomic conditional update ensures concurrent/repeated scans stay strictly idempotent
    const updated = await Transaction.findOneAndUpdate(
      { _id: candidate._id, status: TRANSACTION_STATUS.BORROWED },
      {
        $set: {
          status: TRANSACTION_STATUS.OVERDUE,
          wasOverdue: true,
          overdueDetectedAt: now,
        },
        $push: {
          history: {
            status: TRANSACTION_STATUS.OVERDUE,
            changedBy: null,
            actorRole: 'SYSTEM',
            note: 'Automatically flagged overdue by scheduled background job',
            changedAt: now,
          },
        },
      },
      { new: true }
    );

    if (!updated) continue;

    markedOverdueCount += 1;
    affectedBorrowers.add(String(candidate.borrower));

    const itemTitle = candidate.item?.title || 'borrowed item';
    notificationsToSend.push(
      {
        recipient: candidate.borrower,
        type: NOTIFICATION_TYPES.ITEM_OVERDUE,
        title: 'Overdue Item Notice',
        message: `"${itemTitle}" is past its expected return date (${new Date(candidate.expectedReturnDate).toDateString()}). Please initiate return immediately.`,
        resourceType: 'TRANSACTION',
        resourceId: candidate._id,
      },
      {
        recipient: candidate.owner,
        type: NOTIFICATION_TYPES.ITEM_OVERDUE,
        title: 'Item Marked Overdue',
        message: `Your item "${itemTitle}" is past its expected return date. You may contact the borrower or raise a dispute if needed.`,
        resourceType: 'TRANSACTION',
        resourceId: candidate._id,
      }
    );

    await logAudit({
      actor: null,
      actorRole: 'SYSTEM',
      action: AUDIT_ACTIONS.TRANSACTION_MARKED_OVERDUE,
      resourceType: 'TRANSACTION',
      resourceId: candidate._id,
      metadata: {
        expectedReturnDate: candidate.expectedReturnDate,
        detectedAt: now,
      },
    });
  }

  // 2. Send upcoming return reminders (24h window by default), once per transaction
  const reminderCutoff = new Date(now.getTime() + config.overdueJob.reminderHoursBeforeDue * 60 * 60 * 1000);
  const dueSoon = await Transaction.find({
    status: TRANSACTION_STATUS.BORROWED,
    expectedReturnDate: { $gte: now, $lte: reminderCutoff },
    reminderSentAt: null,
  })
    .populate('item', 'title')
    .lean();

  let remindersSentCount = 0;
  for (const txn of dueSoon) {
    const marked = await Transaction.findOneAndUpdate(
      { _id: txn._id, reminderSentAt: null },
      { $set: { reminderSentAt: now } }
    );
    if (!marked) continue;

    remindersSentCount += 1;
    notificationsToSend.push({
      recipient: txn.borrower,
      type: NOTIFICATION_TYPES.BORROW_REMINDER,
      title: 'Upcoming Return Reminder',
      message: `"${txn.item?.title || 'Borrowed item'}" is due back on ${new Date(txn.expectedReturnDate).toDateString()}.`,
      resourceType: 'TRANSACTION',
      resourceId: txn._id,
    });
  }

  if (notificationsToSend.length > 0) {
    await createManyNotifications(notificationsToSend);
  }

  // Recalculate trust score for every borrower who just incurred an overdue record
  await Promise.all([...affectedBorrowers].map((userId) => recalculateTrustScore(userId)));

  logger.info('Overdue background scan finished', {
    markedOverdueCount,
    remindersSentCount,
    scannedAt: now.toISOString(),
  });

  return {
    markedOverdueCount,
    remindersSentCount,
    scannedAt: now,
  };
}

module.exports = {
  runOverdueScan,
};

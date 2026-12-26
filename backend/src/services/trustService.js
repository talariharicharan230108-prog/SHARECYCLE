'use strict';

const mongoose = require('mongoose');
const { User, Transaction, Review, Dispute } = require('../models');
const {
  TRUST_WEIGHTS,
  TRANSACTION_STATUS,
  DISPUTE_STATUS,
  DISPUTE_OUTCOMES,
} = require('../constants');

/**
 * Pure trust score calculator (easy to unit-test and explain during evaluation).
 *
 * Score formula (0 - 100):
 *   base (50)
 *   + min(completedReturns * 4, 24)
 *   + min(onTimeReturns * 3, 18)
 *   + max(overdueCount * -6, -30)
 *   + max(verifiedDisputesAgainst * -12, -36)
 *   + confidence-weighted review delta: ((avgRating - 3) * 5) * min(reviewCount / 5, 1)
 */
function computeTrustScore({
  completedReturns = 0,
  onTimeReturns = 0,
  overdueCount = 0,
  verifiedDisputesAgainst = 0,
  averageRating = 0,
  reviewCount = 0,
}) {
  const completedBonus = Math.min(
    completedReturns * TRUST_WEIGHTS.PER_COMPLETED_RETURN,
    TRUST_WEIGHTS.MAX_COMPLETED_BONUS
  );
  const onTimeBonus = Math.min(
    onTimeReturns * TRUST_WEIGHTS.PER_ONTIME_RETURN,
    TRUST_WEIGHTS.MAX_ONTIME_BONUS
  );
  const overduePenalty = Math.max(
    overdueCount * TRUST_WEIGHTS.PER_OVERDUE_PENALTY,
    TRUST_WEIGHTS.MAX_OVERDUE_PENALTY
  );
  const disputePenalty = Math.max(
    verifiedDisputesAgainst * TRUST_WEIGHTS.PER_VERIFIED_DISPUTE_PENALTY,
    TRUST_WEIGHTS.MAX_DISPUTE_PENALTY
  );

  let reviewAdjustment = 0;
  if (reviewCount > 0 && averageRating > 0) {
    const confidence = Math.min(reviewCount / TRUST_WEIGHTS.REVIEW_CONFIDENCE_THRESHOLD, 1);
    const rawDelta = (averageRating - 3) * 5; // range -10 to +10
    reviewAdjustment = Math.max(
      -TRUST_WEIGHTS.MAX_REVIEW_ADJUSTMENT,
      Math.min(TRUST_WEIGHTS.MAX_REVIEW_ADJUSTMENT, rawDelta * confidence)
    );
  }

  const rawScore =
    TRUST_WEIGHTS.BASE_SCORE +
    completedBonus +
    onTimeBonus +
    overduePenalty +
    disputePenalty +
    reviewAdjustment;

  const clamped = Math.max(TRUST_WEIGHTS.MIN_SCORE, Math.min(TRUST_WEIGHTS.MAX_SCORE, rawScore));
  return Math.round(clamped * 10) / 10;
}

/**
 * Recomputes a user's trust score exclusively from authoritative MongoDB records.
 */
async function recalculateTrustScore(userId) {
  const objectId = new mongoose.Types.ObjectId(userId);

  const [completedTxns, activeOverdueCount, verifiedDisputesAgainst, reviewStats] =
    await Promise.all([
      Transaction.find({
        borrower: objectId,
        status: TRANSACTION_STATUS.RETURNED,
      })
        .select('expectedReturnDate actualReturnDate wasOverdue')
        .lean(),
      Transaction.countDocuments({
        borrower: objectId,
        status: TRANSACTION_STATUS.OVERDUE,
      }),
      Dispute.countDocuments({
        faultUser: objectId,
        status: DISPUTE_STATUS.RESOLVED,
        outcome: {
          $in: [
            DISPUTE_OUTCOMES.UPHELD_AGAINST_BORROWER,
            DISPUTE_OUTCOMES.UPHELD_AGAINST_OWNER,
          ],
        },
      }),
      Review.aggregate([
        { $match: { reviewee: objectId } },
        {
          $group: {
            _id: null,
            avgRating: { $avg: '$rating' },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

  const completedReturns = completedTxns.length;
  let onTimeReturns = 0;
  let returnedOverdueCount = 0;

  for (const txn of completedTxns) {
    const returnedOnTime =
      !txn.wasOverdue &&
      txn.actualReturnDate &&
      txn.expectedReturnDate &&
      new Date(txn.actualReturnDate) <= new Date(txn.expectedReturnDate);

    if (returnedOnTime) {
      onTimeReturns += 1;
    } else if (
      txn.wasOverdue ||
      (txn.actualReturnDate &&
        txn.expectedReturnDate &&
        new Date(txn.actualReturnDate) > new Date(txn.expectedReturnDate))
    ) {
      returnedOverdueCount += 1;
    }
  }

  const overdueCount = returnedOverdueCount + activeOverdueCount;
  const avgRating = reviewStats.length ? Math.round(reviewStats[0].avgRating * 100) / 100 : 0;
  const reviewCount = reviewStats.length ? reviewStats[0].count : 0;

  const breakdown = {
    completedReturns,
    onTimeReturns,
    overdueCount,
    verifiedDisputesAgainst,
    averageRating: avgRating,
    reviewCount,
    lastCalculatedAt: new Date(),
  };

  const trustScore = computeTrustScore(breakdown);

  const updated = await User.findByIdAndUpdate(
    objectId,
    { $set: { trustScore, trustBreakdown: breakdown } },
    { new: true }
  );

  return { trustScore, trustBreakdown: breakdown, user: updated };
}

module.exports = {
  computeTrustScore,
  recalculateTrustScore,
};

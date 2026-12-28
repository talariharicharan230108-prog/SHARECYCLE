'use strict';

const mongoose = require('mongoose');
const { TRANSACTION_STATUS, ITEM_CONDITIONS } = require('../constants');

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: Object.values(TRANSACTION_STATUS), required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorRole: { type: String, default: 'STUDENT' },
    note: { type: String, trim: true, maxlength: 400, default: '' },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const transactionSchema = new mongoose.Schema(
  {
    borrowRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BorrowRequest',
      required: true,
      unique: true,
    },
    item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    borrower: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    startDate: { type: Date, required: true },
    expectedReturnDate: {
      type: Date,
      required: true,
      validate: {
        validator(val) {
          return this.startDate && val > this.startDate;
        },
        message: 'Expected return date must be after start date',
      },
    },
    handedOverAt: { type: Date, default: null },
    returnRequestedAt: { type: Date, default: null },
    actualReturnDate: { type: Date, default: null },
    isLateReturn: { type: Boolean, default: false },
    wasOverdue: { type: Boolean, default: false },
    overdueDetectedAt: { type: Date, default: null },
    reminderSentAt: { type: Date, default: null },
    status: {
      type: String,
      enum: Object.values(TRANSACTION_STATUS),
      default: TRANSACTION_STATUS.APPROVED,
      index: true,
    },
    conditionAtHandover: { type: String, enum: [...ITEM_CONDITIONS, null], default: null },
    handoverNotes: { type: String, trim: true, maxlength: 400, default: '' },
    conditionAtReturn: { type: String, enum: [...ITEM_CONDITIONS, null], default: null },
    returnNotes: { type: String, trim: true, maxlength: 400, default: '' },
    ownerContactPhone: {
      type: String,
      trim: true,
      maxlength: 20,
      default: null,
      select: false,
    },
    history: { type: [statusHistorySchema], default: [] },
  },
  { timestamps: true, versionKey: false }
);

transactionSchema.index({ item: 1, status: 1, startDate: 1, expectedReturnDate: 1 });
transactionSchema.index({ borrower: 1, status: 1, createdAt: -1 });
transactionSchema.index({ owner: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('Transaction', transactionSchema);

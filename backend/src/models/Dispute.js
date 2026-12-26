'use strict';

const mongoose = require('mongoose');
const {
  DISPUTE_REASONS,
  DISPUTE_STATUS,
  DISPUTE_OUTCOMES,
  TRANSACTION_STATUS,
} = require('../constants');

const evidenceImageSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true, trim: true },
    originalName: { type: String, required: true, trim: true, maxlength: 200 },
    mimeType: { type: String, required: true, enum: ['image/jpeg', 'image/png', 'image/webp'] },
    sizeBytes: { type: Number, required: true, min: 1 },
    // Protected streaming endpoint (requires reporter/respondent/ADMIN auth)
    url: { type: String, required: true },
  },
  { _id: false }
);

const resolutionHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: Object.values(DISPUTE_STATUS), required: true },
    outcome: { type: String, enum: Object.values(DISPUTE_OUTCOMES), default: DISPUTE_OUTCOMES.NONE },
    note: { type: String, trim: true, maxlength: 1000, required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const disputeSchema = new mongoose.Schema(
  {
    transaction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      required: [true, 'Transaction reference is required'],
      index: true,
    },
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: [true, 'Item reference is required'],
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reporter reference is required'],
      index: true,
    },
    respondent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Respondent reference is required'],
      index: true,
    },
    reason: {
      type: String,
      enum: DISPUTE_REASONS,
      required: [true, 'Dispute reason is required'],
    },
    description: {
      type: String,
      required: [true, 'Dispute description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [1500, 'Description cannot exceed 1500 characters'],
    },
    evidenceImages: {
      type: [evidenceImageSchema],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 4,
        message: 'Maximum 4 evidence images are allowed per dispute.',
      },
    },
    status: {
      type: String,
      enum: Object.values(DISPUTE_STATUS),
      default: DISPUTE_STATUS.OPEN,
      index: true,
    },
    outcome: {
      type: String,
      enum: Object.values(DISPUTE_OUTCOMES),
      default: DISPUTE_OUTCOMES.NONE,
    },
    faultUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    resolutionNotes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    previousTransactionStatus: {
      type: String,
      enum: Object.values(TRANSACTION_STATUS),
      required: true,
    },
    resolutionHistory: {
      type: [resolutionHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

disputeSchema.index({ status: 1, createdAt: -1 });
disputeSchema.index({ faultUser: 1, status: 1, outcome: 1 });

module.exports = mongoose.model('Dispute', disputeSchema);

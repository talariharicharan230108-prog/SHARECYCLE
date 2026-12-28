'use strict';

const mongoose = require('mongoose');
const { BORROW_REQUEST_STATUS } = require('../constants');

const borrowRequestSchema = new mongoose.Schema(
  {
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: [true, 'Item reference is required'],
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner reference is required'],
      index: true,
    },
    borrower: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Borrower reference is required'],
      index: true,
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
      validate: {
        validator(val) {
          return this.startDate && val > this.startDate;
        },
        message: 'End date must be after start date',
      },
    },
    message: {
      type: String,
      trim: true,
      maxlength: [500, 'Request message cannot exceed 500 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: Object.values(BORROW_REQUEST_STATUS),
      default: BORROW_REQUEST_STATUS.PENDING,
      index: true,
    },
    decisionNote: {
      type: String,
      trim: true,
      maxlength: [400, 'Decision note cannot exceed 400 characters'],
      default: '',
    },
    decidedAt: {
      type: Date,
      default: null,
    },
    decidedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    ownerContactPhone: {
      type: String,
      trim: true,
      maxlength: 20,
      default: null,
      select: false,
    },
    transaction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Fast overlap queries and duplicate active request checks
borrowRequestSchema.index({ item: 1, status: 1, startDate: 1, endDate: 1 });
borrowRequestSchema.index({ borrower: 1, item: 1, status: 1 });
borrowRequestSchema.index({ owner: 1, status: 1, createdAt: -1 });
borrowRequestSchema.index({ borrower: 1, createdAt: -1 });

module.exports = mongoose.model('BorrowRequest', borrowRequestSchema);

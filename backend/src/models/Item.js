'use strict';

const mongoose = require('mongoose');
const { ITEM_CATEGORIES, ITEM_CONDITIONS, ITEM_STATUS, DEFAULT_MAX_BORROW_DAYS } = require('../constants');

const itemImageSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true, trim: true },
    originalName: { type: String, required: true, trim: true, maxlength: 200 },
    mimeType: { type: String, required: true, enum: ['image/jpeg', 'image/png', 'image/webp'] },
    sizeBytes: { type: Number, required: true, min: 1 },
    url: { type: String, required: true },
  },
  { _id: false }
);

const itemSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 100 },
    description: { type: String, required: true, trim: true, minlength: 10, maxlength: 1500 },
    category: { type: String, required: true, enum: ITEM_CATEGORIES, index: true },
    condition: { type: String, required: true, enum: ITEM_CONDITIONS, index: true },
    images: {
      type: [itemImageSchema],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 5,
        message: 'A maximum of 5 images are allowed per item.',
      },
    },
    pickupLocation: { type: String, trim: true, maxlength: 150, default: 'Campus Library / Mutual Point' },
    tags: {
      type: [String],
      default: [],
      validate: { validator: (arr) => arr.length <= 10, message: 'Maximum 10 tags allowed.' },
    },
    maxBorrowDays: { type: Number, default: 14, min: 1, max: DEFAULT_MAX_BORROW_DAYS },
    isAvailable: { type: Boolean, default: true, index: true },
    status: { type: String, enum: Object.values(ITEM_STATUS), default: ITEM_STATUS.AVAILABLE, index: true },
    institutionCode: { type: String, trim: true, uppercase: true, default: null, index: true },
    borrowCount: { type: Number, default: 0, min: 0 },
    // Atomic lock fallback when MongoDB runs standalone (without replica-set transactions)
    isBookingLocked: { type: Boolean, default: false, select: false },
    bookingLockedAt: { type: Date, default: null, select: false },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true, versionKey: false }
);

itemSchema.index({ deletedAt: 1, status: 1, category: 1, createdAt: -1 });
itemSchema.index({ owner: 1, deletedAt: 1, createdAt: -1 });
itemSchema.index({ title: 'text', description: 'text', tags: 'text' });

module.exports = mongoose.model('Item', itemSchema);

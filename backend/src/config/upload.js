'use strict';

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const config = require('./env');
const { ApiError } = require('../utils/helpers');
const { ALLOWED_IMAGE_MIMES, ALLOWED_IMAGE_EXTENSIONS } = require('../constants');

const ITEMS_UPLOAD_DIR = path.join(config.uploads.rootDir, 'items');
const DISPUTES_UPLOAD_DIR = path.join(config.uploads.rootDir, 'disputes');
fs.mkdirSync(ITEMS_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(DISPUTES_UPLOAD_DIR, { recursive: true });

function sanitizeExtension(originalName, mimeType) {
  const rawExt = path.extname(originalName || '').toLowerCase();
  if (ALLOWED_IMAGE_EXTENSIONS.includes(rawExt)) {
    return rawExt === '.jpeg' ? '.jpg' : rawExt;
  }
  const mimeToExt = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
  };
  return mimeToExt[mimeType] || '';
}

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    cb(null, ITEMS_UPLOAD_DIR);
  },
  filename(_req, file, cb) {
    const safeExt = sanitizeExtension(file.originalname, file.mimetype);
    cb(null, `item-${Date.now()}-${crypto.randomUUID()}${safeExt}`);
  },
});

function imageFileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.includes(file.mimetype)) {
    return cb(
      ApiError.badRequest(
        'Unsupported file type. Only JPEG, PNG, and WebP images are allowed.',
        null,
        'INVALID_FILE_TYPE'
      ),
      false
    );
  }
  if (!ALLOWED_IMAGE_EXTENSIONS.includes(ext)) {
    return cb(
      ApiError.badRequest(
        'Unsupported file extension. Only .jpg, .jpeg, .png, and .webp are allowed.',
        null,
        'INVALID_FILE_EXTENSION'
      ),
      false
    );
  }
  return cb(null, true);
}

const itemImageUpload = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: config.uploads.maxFileSizeBytes,
    files: config.uploads.maxItemImages,
  },
});

const disputeStorage = multer.diskStorage({
  destination(_req, _file, cb) {
    cb(null, DISPUTES_UPLOAD_DIR);
  },
  filename(_req, file, cb) {
    const safeExt = sanitizeExtension(file.originalname, file.mimetype);
    cb(null, `dispute-${Date.now()}-${crypto.randomUUID()}${safeExt}`);
  },
});

const disputeImageUpload = multer({
  storage: disputeStorage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: config.uploads.maxFileSizeBytes,
    files: config.uploads.maxDisputeImages,
  },
});

module.exports = {
  ITEMS_UPLOAD_DIR,
  DISPUTES_UPLOAD_DIR,
  itemImageUpload,
  disputeImageUpload,
};

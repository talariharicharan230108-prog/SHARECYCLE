'use strict';

const fs = require('fs');
const { pipeline } = require('stream/promises');
const express = require('express');
const { ApiError, asyncHandler, resolveSafeFilePath, fileExists } = require('../utils/helpers');
const { authenticate } = require('../middleware/auth');
const { Dispute } = require('../models');
const { ROLES } = require('../constants');
const { ITEMS_UPLOAD_DIR, DISPUTES_UPLOAD_DIR } = require('../config/upload');

const router = express.Router();

const MIME_MAP = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

// Streams item images with strict path-traversal protection
router.get(
  '/items/:filename',
  asyncHandler(async (req, res) => {
    const { filename } = req.params;
    const safePath = resolveSafeFilePath(ITEMS_UPLOAD_DIR, filename);
    if (!safePath) throw ApiError.badRequest('Invalid filename');
    if (!(await fileExists(safePath))) throw ApiError.notFound('Image not found');

    const dotIdx = filename.lastIndexOf('.');
    const ext = dotIdx >= 0 ? filename.slice(dotIdx).toLowerCase() : '';
    res.setHeader('Content-Type', MIME_MAP[ext] || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    await pipeline(fs.createReadStream(safePath), res);
  })
);

// Protected dispute evidence stream (reporter, respondent, or ADMIN only)
router.get(
  '/disputes/:filename',
  authenticate,
  asyncHandler(async (req, res) => {
    const { filename } = req.params;
    const safePath = resolveSafeFilePath(DISPUTES_UPLOAD_DIR, filename);
    if (!safePath) throw ApiError.badRequest('Invalid filename');

    const dispute = await Dispute.findOne({ 'evidenceImages.filename': filename }).lean();
    if (!dispute) throw ApiError.notFound('Evidence image not found');

    const uid = String(req.user._id);
    const isParty = uid === String(dispute.reporter) || uid === String(dispute.respondent);
    if (!isParty && req.user.role !== ROLES.ADMIN) {
      throw ApiError.forbidden('Only dispute participants or an admin may view evidence images');
    }
    if (!(await fileExists(safePath))) throw ApiError.notFound('Evidence image not found');

    const dotIdx = filename.lastIndexOf('.');
    const ext = dotIdx >= 0 ? filename.slice(dotIdx).toLowerCase() : '';
    res.setHeader('Content-Type', MIME_MAP[ext] || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'private, no-store');
    await pipeline(fs.createReadStream(safePath), res);
  })
);

module.exports = router;

'use strict';

const fs = require('fs');
const { pipeline } = require('stream/promises');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { Dispute } = require('../models');
const { ITEMS_UPLOAD_DIR, DISPUTES_UPLOAD_DIR } = require('../config/upload');
const { resolveSafeFilePath, fileExists } = require('../utils/fileUtils');
const { assertParticipantOrAdmin } = require('../middleware/ownership');

const MIME_MAP = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function getMimeFromFilename(filename) {
  const dotIdx = filename.lastIndexOf('.');
  const ext = dotIdx >= 0 ? filename.slice(dotIdx).toLowerCase() : '';
  return MIME_MAP[ext] || 'application/octet-stream';
}

async function streamFile(res, filePath, filename) {
  res.setHeader('Content-Type', getMimeFromFilename(filename));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  const readStream = fs.createReadStream(filePath);
  await pipeline(readStream, res);
}

/**
 * Streams public item listing images with strict path-traversal protection.
 */
const serveItemImage = asyncHandler(async (req, res) => {
  const { filename } = req.params;
  const safePath = resolveSafeFilePath(ITEMS_UPLOAD_DIR, filename);
  if (!safePath) {
    throw ApiError.badRequest('Invalid filename');
  }
  if (!(await fileExists(safePath))) {
    throw ApiError.notFound('Image not found');
  }
  await streamFile(res, safePath, filename);
});

/**
 * Streams private dispute evidence images ONLY to the dispute reporter,
 * respondent, or an administrator. Prevents unauthorized file access.
 */
const serveDisputeImage = asyncHandler(async (req, res) => {
  const { filename } = req.params;
  const safePath = resolveSafeFilePath(DISPUTES_UPLOAD_DIR, filename);
  if (!safePath) {
    throw ApiError.badRequest('Invalid filename');
  }

  const dispute = await Dispute.findOne({ 'evidenceImages.filename': filename })
    .select('reporter respondent')
    .lean();

  if (!dispute) {
    throw ApiError.notFound('Evidence image not found');
  }

  assertParticipantOrAdmin(
    dispute.reporter,
    dispute.respondent,
    req.user,
    'You are not authorized to view this dispute evidence file'
  );

  if (!(await fileExists(safePath))) {
    throw ApiError.notFound('Evidence file is missing from storage');
  }

  await streamFile(res, safePath, filename);
});

module.exports = {
  serveItemImage,
  serveDisputeImage,
};

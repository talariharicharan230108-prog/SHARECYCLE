'use strict';

const crypto = require('crypto');
const fs = require('fs').promises;
const path = require('path');
const jwt = require('jsonwebtoken');
const config = require('../config/env');

// ---- Operational Error Class ----
class ApiError extends Error {
  constructor(statusCode, message, code = 'APP_ERROR', details = null) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message = 'Bad request', details = null, code = 'BAD_REQUEST') {
    return new ApiError(400, message, code, details);
  }
  static unauthorized(message = 'Authentication required', code = 'UNAUTHORIZED') {
    return new ApiError(401, message, code);
  }
  static forbidden(message = 'Forbidden', code = 'FORBIDDEN') {
    return new ApiError(403, message, code);
  }
  static notFound(message = 'Resource not found', code = 'NOT_FOUND') {
    return new ApiError(404, message, code);
  }
  static conflict(message = 'Resource conflict', code = 'CONFLICT', details = null) {
    return new ApiError(409, message, code, details);
  }
}

// ---- Standard Response Envelope ----
const ApiResponse = {
  send(res, statusCode, message, data = null, meta = null) {
    return res.status(statusCode).json({
      success: statusCode >= 200 && statusCode < 300,
      message,
      ...(data !== null ? { data } : {}),
      ...(meta !== null ? { meta } : {}),
    });
  },
  ok: (res, message = 'Success', data = null, meta = null) =>
    ApiResponse.send(res, 200, message, data, meta),
  created: (res, message = 'Created successfully', data = null, meta = null) =>
    ApiResponse.send(res, 201, message, data, meta),
};

// ---- Async Route Wrapper ----
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// ---- JWT Helpers (with tokenVersion revocation) ----
function signAccessToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      tv: user.tokenVersion ?? 0,
      jti: crypto.randomUUID(),
    },
    config.jwt.secret,
    {
      algorithm: 'HS256',
      expiresIn: config.jwt.expiresIn,
      issuer: config.jwt.issuer,
      audience: config.jwt.audience,
    }
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, config.jwt.secret, {
    algorithms: ['HS256'],
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
  });
}

// ---- Date Helpers ----
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfDayUTC(date) {
  const d = parseDate(date);
  return d ? new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0)) : null;
}

function endOfDayUTC(date) {
  const d = parseDate(date);
  return d ? new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999)) : null;
}

function diffInDays(start, end) {
  const s = parseDate(start);
  const e = parseDate(end);
  return s && e ? Math.ceil((e.getTime() - s.getTime()) / MS_PER_DAY) : 0;
}

// ---- Query Helpers (ReDoS-safe regex, pagination, whitelisted sort) ----
function escapeRegex(value) {
  return typeof value === 'string' ? value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
}

function parsePagination(query = {}, defaults = { page: 1, limit: 12, maxLimit: 100 }) {
  const rawPage = Number.parseInt(query.page, 10);
  const rawLimit = Number.parseInt(query.limit, 10);
  const page = Number.isNaN(rawPage) || rawPage < 1 ? defaults.page : rawPage;
  const limit = Number.isNaN(rawLimit) || rawLimit < 1
    ? defaults.limit
    : Math.min(rawLimit, defaults.maxLimit);
  return { page, limit, skip: (page - 1) * limit };
}

function parseSort(sortInput, allowedMap, defaultSort = { createdAt: -1 }) {
  if (!sortInput || typeof sortInput !== 'string') return defaultSort;
  const key = sortInput.trim();
  return Object.prototype.hasOwnProperty.call(allowedMap, key) ? allowedMap[key] : defaultSort;
}

function buildPaginationMeta(total, page, limit) {
  const totalPages = Math.max(Math.ceil(total / limit), 1);
  return {
    total,
    page,
    limit,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}

// ---- File Security Helpers (magic bytes, traversal guard, cleanup) ----
async function detectImageMimeFromMagicBytes(filePath) {
  let handle;
  try {
    handle = await fs.open(filePath, 'r');
    const buffer = Buffer.alloc(12);
    const { bytesRead } = await handle.read(buffer, 0, 12, 0);
    if (bytesRead < 4) return null;

    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return 'image/jpeg';
    }
    if (
      bytesRead >= 8 &&
      buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
      buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
    ) {
      return 'image/png';
    }
    if (
      bytesRead >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'image/webp';
    }
    return null;
  } finally {
    if (handle) await handle.close();
  }
}

function resolveSafeFilePath(baseDir, filename) {
  if (!filename || typeof filename !== 'string') return null;
  const baseName = path.basename(filename);
  if (baseName !== filename || baseName.includes('\0') || baseName.startsWith('.')) return null;
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, baseName);
  return resolvedTarget.startsWith(resolvedBase + path.sep) ? resolvedTarget : null;
}

async function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    await fs.unlink(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

async function safeUnlinkMany(files = []) {
  await Promise.allSettled(files.map((f) => safeUnlink(typeof f === 'string' ? f : f?.path)));
}

async function fileExists(filePath) {
  try {
    return (await fs.stat(filePath)).isFile();
  } catch {
    return false;
  }
}

module.exports = {
  ApiError,
  ApiResponse,
  asyncHandler,
  signAccessToken,
  verifyAccessToken,
  parseDate,
  startOfDayUTC,
  endOfDayUTC,
  diffInDays,
  escapeRegex,
  parsePagination,
  parseSort,
  buildPaginationMeta,
  detectImageMimeFromMagicBytes,
  resolveSafeFilePath,
  safeUnlink,
  safeUnlinkMany,
  fileExists,
};

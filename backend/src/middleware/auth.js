'use strict';

const { User } = require('../models');
const { ApiError, asyncHandler, verifyAccessToken } = require('../utils/helpers');
const { ACCOUNT_STATUS, ACTOR_CONTEXT, ROLES } = require('../constants');

function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  const parts = authHeader.trim().split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return null;
  return parts[1].trim() || null;
}

/**
 * Verifies JWT signature, claims, tokenVersion revocation, and active account status.
 */
const authenticate = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    throw ApiError.unauthorized('Authentication token is missing', 'TOKEN_MISSING');
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Authentication token has expired', 'TOKEN_EXPIRED');
    }
    throw ApiError.unauthorized('Invalid authentication token', 'TOKEN_INVALID');
  }

  const user = await User.findById(decoded.sub).select('+tokenVersion');
  if (!user) {
    throw ApiError.unauthorized('User account no longer exists', 'USER_NOT_FOUND');
  }
  if ((decoded.tv ?? 0) !== (user.tokenVersion ?? 0)) {
    throw ApiError.unauthorized('Token has been revoked. Please log in again.', 'TOKEN_REVOKED');
  }
  if (user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw ApiError.forbidden(
      `Account is ${user.accountStatus.toLowerCase()}. Please contact support.`,
      'ACCOUNT_INACTIVE'
    );
  }

  req.user = user;
  req.auth = { userId: String(user._id), role: user.role, tokenId: decoded.jti || null };
  next();
});

/**
 * Role-Based Access Control (RBAC) middleware factory.
 */
function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized('Authentication required'));
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        ApiError.forbidden('You do not have the required role to access this resource', 'ROLE_FORBIDDEN')
      );
    }
    return next();
  };
}

// ---- Resource Ownership Helpers ----

function getActorRoles(record, user) {
  const roles = [];
  if (!user) return roles;
  const uid = String(user._id);
  if (uid === String(record.owner?._id || record.owner)) roles.push(ACTOR_CONTEXT.OWNER);
  if (uid === String(record.borrower?._id || record.borrower)) roles.push(ACTOR_CONTEXT.BORROWER);
  if (user.role === ROLES.ADMIN) roles.push(ACTOR_CONTEXT.ADMIN);
  return roles;
}

function assertOwnerOrAdmin(resourceOwnerId, user, message = 'Only the owner or an admin may perform this action') {
  if (!user) throw ApiError.unauthorized();
  const isOwner = String(resourceOwnerId?._id || resourceOwnerId) === String(user._id);
  if (!isOwner && user.role !== ROLES.ADMIN) {
    throw ApiError.forbidden(message, 'OWNERSHIP_REQUIRED');
  }
}

function assertParticipantOrAdmin(ownerId, borrowerId, user, message = 'You are not a participant in this record') {
  if (!user) throw ApiError.unauthorized();
  const uid = String(user._id);
  const isOwner = String(ownerId?._id || ownerId) === uid;
  const isBorrower = String(borrowerId?._id || borrowerId) === uid;
  if (!isOwner && !isBorrower && user.role !== ROLES.ADMIN) {
    throw ApiError.forbidden(message, 'PARTICIPANT_REQUIRED');
  }
}

module.exports = {
  authenticate,
  authorizeRoles,
  extractBearerToken,
  getActorRoles,
  assertOwnerOrAdmin,
  assertParticipantOrAdmin,
};

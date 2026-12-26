'use strict';

const ApiError = require('../utils/ApiError');
const { ROLES, ACTOR_CONTEXT } = require('../constants');

/**
 * Resolves logical actor contexts (OWNER, BORROWER, ADMIN) for a resource
 * relative to the authenticated user. Used by the centralized state machine.
 */
function getTransactionActorRoles(transaction, user) {
  const roles = [];
  if (!user) return roles;
  const userId = String(user._id);
  const ownerId = String(transaction.owner?._id || transaction.owner);
  const borrowerId = String(transaction.borrower?._id || transaction.borrower);

  if (userId === ownerId) roles.push(ACTOR_CONTEXT.OWNER);
  if (userId === borrowerId) roles.push(ACTOR_CONTEXT.BORROWER);
  if (user.role === ROLES.ADMIN) roles.push(ACTOR_CONTEXT.ADMIN);
  return roles;
}

function assertOwnerOrAdmin(resourceOwnerId, user, message = 'Only the resource owner or an administrator may perform this action') {
  if (!user) throw ApiError.unauthorized();
  const isOwner = String(resourceOwnerId?._id || resourceOwnerId) === String(user._id);
  const isAdmin = user.role === ROLES.ADMIN;
  if (!isOwner && !isAdmin) {
    throw ApiError.forbidden(message, 'OWNERSHIP_REQUIRED');
  }
}

function assertParticipantOrAdmin(ownerId, borrowerId, user, message = 'You are not authorized to access this record') {
  if (!user) throw ApiError.unauthorized();
  const uid = String(user._id);
  const isOwner = String(ownerId?._id || ownerId) === uid;
  const isBorrower = String(borrowerId?._id || borrowerId) === uid;
  const isAdmin = user.role === ROLES.ADMIN;
  if (!isOwner && !isBorrower && !isAdmin) {
    throw ApiError.forbidden(message, 'PARTICIPANT_REQUIRED');
  }
}

module.exports = {
  getTransactionActorRoles,
  assertOwnerOrAdmin,
  assertParticipantOrAdmin,
};

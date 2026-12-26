'use strict';

const {
  BORROW_REQUEST_STATUS,
  TRANSACTION_STATUS,
  ACTOR_CONTEXT,
} = require('./index');

/**
 * Centralized finite state machine definitions.
 * Every status transition in ShareCycle MUST be validated against these maps
 * to guarantee lifecycle integrity and role/ownership authorization.
 */

const BORROW_REQUEST_TRANSITIONS = Object.freeze({
  [BORROW_REQUEST_STATUS.PENDING]: Object.freeze({
    [BORROW_REQUEST_STATUS.APPROVED]: [ACTOR_CONTEXT.OWNER],
    [BORROW_REQUEST_STATUS.REJECTED]: [ACTOR_CONTEXT.OWNER],
    [BORROW_REQUEST_STATUS.CANCELLED]: [ACTOR_CONTEXT.BORROWER, ACTOR_CONTEXT.ADMIN],
  }),
  [BORROW_REQUEST_STATUS.APPROVED]: Object.freeze({}),
  [BORROW_REQUEST_STATUS.REJECTED]: Object.freeze({}),
  [BORROW_REQUEST_STATUS.CANCELLED]: Object.freeze({}),
});

const TRANSACTION_TRANSITIONS = Object.freeze({
  [TRANSACTION_STATUS.APPROVED]: Object.freeze({
    [TRANSACTION_STATUS.BORROWED]: [ACTOR_CONTEXT.OWNER],
    [TRANSACTION_STATUS.CANCELLED]: [
      ACTOR_CONTEXT.BORROWER,
      ACTOR_CONTEXT.OWNER,
      ACTOR_CONTEXT.ADMIN,
    ],
  }),
  [TRANSACTION_STATUS.BORROWED]: Object.freeze({
    [TRANSACTION_STATUS.RETURN_REQUESTED]: [ACTOR_CONTEXT.BORROWER],
    [TRANSACTION_STATUS.OVERDUE]: [ACTOR_CONTEXT.SYSTEM, ACTOR_CONTEXT.ADMIN],
    [TRANSACTION_STATUS.DISPUTED]: [
      ACTOR_CONTEXT.OWNER,
      ACTOR_CONTEXT.BORROWER,
      ACTOR_CONTEXT.ADMIN,
    ],
  }),
  [TRANSACTION_STATUS.OVERDUE]: Object.freeze({
    [TRANSACTION_STATUS.RETURN_REQUESTED]: [ACTOR_CONTEXT.BORROWER],
    [TRANSACTION_STATUS.RETURNED]: [ACTOR_CONTEXT.OWNER, ACTOR_CONTEXT.ADMIN],
    [TRANSACTION_STATUS.DISPUTED]: [
      ACTOR_CONTEXT.OWNER,
      ACTOR_CONTEXT.BORROWER,
      ACTOR_CONTEXT.ADMIN,
    ],
  }),
  [TRANSACTION_STATUS.RETURN_REQUESTED]: Object.freeze({
    [TRANSACTION_STATUS.RETURNED]: [ACTOR_CONTEXT.OWNER, ACTOR_CONTEXT.ADMIN],
    [TRANSACTION_STATUS.DISPUTED]: [
      ACTOR_CONTEXT.OWNER,
      ACTOR_CONTEXT.BORROWER,
      ACTOR_CONTEXT.ADMIN,
    ],
  }),
  [TRANSACTION_STATUS.DISPUTED]: Object.freeze({
    [TRANSACTION_STATUS.RETURNED]: [ACTOR_CONTEXT.ADMIN],
    [TRANSACTION_STATUS.OVERDUE]: [ACTOR_CONTEXT.ADMIN],
    [TRANSACTION_STATUS.CANCELLED]: [ACTOR_CONTEXT.ADMIN],
  }),
  [TRANSACTION_STATUS.RETURNED]: Object.freeze({}),
  [TRANSACTION_STATUS.REJECTED]: Object.freeze({}),
  [TRANSACTION_STATUS.CANCELLED]: Object.freeze({}),
});

/**
 * Checks whether a transition from currentStatus -> nextStatus is valid
 * and whether the actor role is permitted to perform it.
 */
function checkTransition(machine, currentStatus, nextStatus, actorRoles) {
  const allowedTargets = machine[currentStatus];
  if (!allowedTargets || !Object.prototype.hasOwnProperty.call(allowedTargets, nextStatus)) {
    return {
      allowed: false,
      reason: `Invalid status transition from ${currentStatus} to ${nextStatus}`,
      code: 'INVALID_TRANSITION',
    };
  }

  const permittedActors = allowedTargets[nextStatus];
  const rolesArray = Array.isArray(actorRoles) ? actorRoles : [actorRoles];
  const hasPermission = rolesArray.some((role) => permittedActors.includes(role));

  if (!hasPermission) {
    return {
      allowed: false,
      reason: `Only ${permittedActors.join(' or ')} may transition status from ${currentStatus} to ${nextStatus}`,
      code: 'FORBIDDEN_TRANSITION',
    };
  }

  return { allowed: true };
}

function validateBorrowRequestTransition(currentStatus, nextStatus, actorRoles) {
  return checkTransition(BORROW_REQUEST_TRANSITIONS, currentStatus, nextStatus, actorRoles);
}

function validateTransactionTransition(currentStatus, nextStatus, actorRoles) {
  return checkTransition(TRANSACTION_TRANSITIONS, currentStatus, nextStatus, actorRoles);
}

module.exports = {
  BORROW_REQUEST_TRANSITIONS,
  TRANSACTION_TRANSITIONS,
  validateBorrowRequestTransition,
  validateTransactionTransition,
};

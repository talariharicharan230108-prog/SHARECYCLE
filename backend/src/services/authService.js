'use strict';

const { User } = require('../models');
const { ApiError, signAccessToken } = require('../utils/helpers');
const { verifyStudentAgainstRegistry } = require('./institutionService');
const { logAudit } = require('./auditService');
const { ROLES, ACCOUNT_STATUS, AUDIT_ACTIONS } = require('../constants');

async function registerStudent(payload, req = null) {
  const email = String(payload.email).toLowerCase().trim();

  const existing = await User.findOne({ email }).select('_id').lean();
  if (existing) {
    throw ApiError.conflict('An account with this email already exists', 'EMAIL_EXISTS');
  }

  // Verify institution & department against SQLite relational registry
  const verification = await verifyStudentAgainstRegistry({
    email,
    institutionCode: payload.institutionCode,
    departmentCode: payload.departmentCode,
    studentRollNumber: payload.studentRollNumber,
  });

  const passwordHash = await User.hashPassword(payload.password);

  // Role is ALWAYS forced server-side to STUDENT
  const user = await User.create({
    fullName: payload.fullName,
    email,
    passwordHash,
    role: ROLES.STUDENT,
    accountStatus: ACCOUNT_STATUS.ACTIVE,
    institutionCode: verification.institutionCode,
    departmentCode: verification.departmentCode,
    studentRollNumber: verification.studentRollNumber,
    isInstitutionVerified: verification.isInstitutionVerified,
    phone: payload.phone || null,
    yearOfStudy: payload.yearOfStudy || null,
    lastLoginAt: new Date(),
  });

  const token = signAccessToken(user);

  await logAudit({
    actor: user._id,
    actorRole: user.role,
    action: AUDIT_ACTIONS.AUTH_REGISTER,
    resourceType: 'USER',
    resourceId: user._id,
    metadata: {
      institutionCode: user.institutionCode,
      isInstitutionVerified: user.isInstitutionVerified,
      verificationSource: verification.verificationSource,
    },
    req,
  });

  return { token, user: user.toJSON(), verificationSource: verification.verificationSource };
}

async function loginUser({ email, password }, req = null) {
  const normalizedEmail = String(email).toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash +tokenVersion');

  if (!user) {
    await logAudit({
      actor: null,
      actorRole: 'ANONYMOUS',
      action: AUDIT_ACTIONS.AUTH_LOGIN_FAILURE,
      resourceType: 'USER',
      metadata: { reason: 'ACCOUNT_NOT_FOUND' },
      req,
    });
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    await logAudit({
      actor: user._id,
      actorRole: user.role,
      action: AUDIT_ACTIONS.AUTH_LOGIN_FAILURE,
      resourceType: 'USER',
      resourceId: user._id,
      metadata: { reason: 'INVALID_PASSWORD' },
      req,
    });
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw ApiError.forbidden(
      `Your account is currently ${user.accountStatus.toLowerCase()}. Please contact an administrator.`,
      'ACCOUNT_INACTIVE'
    );
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signAccessToken(user);

  await logAudit({
    actor: user._id,
    actorRole: user.role,
    action: AUDIT_ACTIONS.AUTH_LOGIN_SUCCESS,
    resourceType: 'USER',
    resourceId: user._id,
    req,
  });

  return { token, user: user.toJSON() };
}

async function logoutUser(user, req = null) {
  await User.findByIdAndUpdate(user._id, { $inc: { tokenVersion: 1 } });
  await logAudit({
    actor: user._id,
    actorRole: user.role,
    action: AUDIT_ACTIONS.AUTH_LOGOUT,
    resourceType: 'USER',
    resourceId: user._id,
    req,
  });
  return { loggedOut: true };
}

async function updateAccountStatus(targetUserId, { accountStatus, reason = '' }, req = null) {
  const targetUser = await User.findById(targetUserId).select('+tokenVersion');
  if (!targetUser) throw ApiError.notFound('User not found');

  if (targetUser.role === ROLES.ADMIN && String(targetUser._id) !== String(req?.user?._id)) {
    throw ApiError.forbidden('Cannot modify another administrator account status');
  }

  const previousStatus = targetUser.accountStatus;
  targetUser.accountStatus = accountStatus;
  if (accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    targetUser.tokenVersion = (targetUser.tokenVersion || 0) + 1;
  }
  await targetUser.save();

  await logAudit({
    action: AUDIT_ACTIONS.USER_STATUS_UPDATED,
    resourceType: 'USER',
    resourceId: targetUser._id,
    metadata: { previousStatus, nextStatus: accountStatus, reason },
    req,
  });

  return targetUser.toJSON();
}

module.exports = {
  registerStudent,
  loginUser,
  logoutUser,
  updateAccountStatus,
};

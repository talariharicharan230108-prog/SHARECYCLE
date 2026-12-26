'use strict';

const { AuditLog } = require('../models');
const logger = require('../config/logger');

/**
 * Dual append-only audit logger:
 * 1. Persists structured records to MongoDB AuditLog collection
 * 2. Appends redacted JSON lines to backend/logs/audit.log
 */
async function logAudit({
  actor = null,
  actorRole = null,
  action,
  resourceType,
  resourceId = null,
  metadata = {},
  req = null,
}) {
  const safeMetadata = logger.redactSensitive(metadata || {});
  const resolvedActor = actor ?? req?.user?._id ?? null;
  const resolvedRole = actorRole || req?.user?.role || (resolvedActor ? 'STUDENT' : 'ANONYMOUS');
  const ipAddress = req?.ip || null;
  const userAgent = req?.headers?.['user-agent']
    ? String(req.headers['user-agent']).slice(0, 300)
    : null;
  const requestId = req?.requestId || null;

  // Always write to append-only audit log file
  logger.writeAuditFile({
    actor: resolvedActor ? String(resolvedActor) : null,
    actorRole: resolvedRole,
    action,
    resourceType,
    resourceId: resourceId ? String(resourceId) : null,
    metadata: safeMetadata,
    ipAddress,
    requestId,
  });

  try {
    await AuditLog.create({
      actor: resolvedActor,
      actorRole: resolvedRole,
      action,
      resourceType,
      resourceId: resourceId ? String(resourceId) : null,
      metadata: safeMetadata,
      ipAddress,
      userAgent,
      requestId,
    });
  } catch (err) {
    logger.error('Failed to persist audit log entry to MongoDB', {
      action,
      resourceType,
      error: err.message,
    });
  }
}

module.exports = { logAudit };

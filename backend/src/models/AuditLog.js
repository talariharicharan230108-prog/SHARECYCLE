'use strict';

const mongoose = require('mongoose');

/**
 * Append-only audit log model.
 * Ordinary students have zero write/update/delete access to this collection,
 * and middleware/services redact sensitive credentials before persistence.
 */
const auditLogSchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    actorRole: {
      type: String,
      enum: ['STUDENT', 'ADMIN', 'SYSTEM', 'ANONYMOUS'],
      default: 'ANONYMOUS',
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      index: true,
    },
    resourceType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
      index: true,
    },
    resourceId: {
      type: String,
      default: null,
      trim: true,
      maxlength: 80,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    ipAddress: {
      type: String,
      default: null,
      maxlength: 64,
    },
    userAgent: {
      type: String,
      default: null,
      maxlength: 300,
    },
    requestId: {
      type: String,
      default: null,
      maxlength: 64,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

// Prevent accidental updates/deletes via Mongoose document instance methods
auditLogSchema.pre('updateOne', function blockUpdate(next) {
  next(new Error('Audit logs are immutable and cannot be modified.'));
});

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ resourceType: 1, resourceId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);

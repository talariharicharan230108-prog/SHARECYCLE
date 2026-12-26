'use strict';

const express = require('express');
const disputeController = require('../controllers/disputeController');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { uploadLimiter } = require('../middleware/rateLimiter');
const validate = require('../middleware/validate');
const createImageUploadGuard = require('../middleware/uploadGuard');
const { disputeImageUpload } = require('../config/upload');
const config = require('../config/env');
const { ROLES } = require('../constants');
const { validateObjectIdParam, validatePaginationQuery } = require('../validators/common');
const { createDisputeValidator, resolveDisputeValidator } = require('../validators/disputeValidator');

const router = express.Router();
const guardDisputeImages = createImageUploadGuard(
  disputeImageUpload,
  'evidenceImages',
  config.uploads.maxDisputeImages
);

router.use(authenticate);

router.post(
  '/',
  uploadLimiter,
  guardDisputeImages,
  createDisputeValidator,
  validate,
  disputeController.createDispute
);
router.get('/', validatePaginationQuery, validate, disputeController.listDisputes);
router.patch(
  '/:id/resolve',
  authorizeRoles(ROLES.ADMIN),
  validateObjectIdParam('id'),
  resolveDisputeValidator,
  validate,
  disputeController.resolveDispute
);

module.exports = router;

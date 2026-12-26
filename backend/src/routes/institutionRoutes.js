'use strict';

const express = require('express');
const { ApiResponse, asyncHandler } = require('../utils/helpers');
const institutionService = require('../services/institutionService');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { ROLES } = require('../constants');
const {
  intIdParamValidator,
  createInstitutionValidator,
  updateInstitutionValidator,
  createDepartmentValidator,
  createVerificationValidator,
  updateVerificationValidator,
} = require('../validators');

const router = express.Router();

// Public list of verified institutions & departments (used by registration form)
router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const institutions = await institutionService.listInstitutions({ verifiedOnly: true });
    return ApiResponse.ok(res, 'Verified institutions retrieved', { institutions });
  })
);

// Admin-only SQLite relational management endpoints
router.use(authenticate, authorizeRoles(ROLES.ADMIN));

router.get(
  '/all',
  asyncHandler(async (_req, res) => {
    const institutions = await institutionService.listInstitutions({ verifiedOnly: false });
    return ApiResponse.ok(res, 'All institutions retrieved', { institutions });
  })
);

router.get(
  '/verifications',
  asyncHandler(async (req, res) => {
    const verifications = await institutionService.listVerifications({
      institutionId: req.query.institutionId ? Number(req.query.institutionId) : undefined,
      status: req.query.status || undefined,
    });
    return ApiResponse.ok(res, 'Student verification records retrieved', { verifications });
  })
);

router.post(
  '/verifications',
  createVerificationValidator,
  validate,
  asyncHandler(async (req, res) => {
    const verification = await institutionService.createVerification(req.body, req);
    return ApiResponse.created(res, 'Verification record created', { verification });
  })
);

router.patch(
  '/verifications/:id',
  updateVerificationValidator,
  validate,
  asyncHandler(async (req, res) => {
    const verification = await institutionService.updateVerificationStatus(req.params.id, req.body, req);
    return ApiResponse.ok(res, 'Verification status updated', { verification });
  })
);

router.get(
  '/:id',
  intIdParamValidator,
  validate,
  asyncHandler(async (req, res) => {
    const institution = await institutionService.getInstitutionById(req.params.id);
    return ApiResponse.ok(res, 'Institution retrieved', { institution });
  })
);

router.post(
  '/',
  createInstitutionValidator,
  validate,
  asyncHandler(async (req, res) => {
    const institution = await institutionService.createInstitution(req.body, req);
    return ApiResponse.created(res, 'Institution created', { institution });
  })
);

router.patch(
  '/:id',
  updateInstitutionValidator,
  validate,
  asyncHandler(async (req, res) => {
    const institution = await institutionService.updateInstitution(req.params.id, req.body, req);
    return ApiResponse.ok(res, 'Institution updated', { institution });
  })
);

router.delete(
  '/:id',
  intIdParamValidator,
  validate,
  asyncHandler(async (req, res) => {
    const result = await institutionService.deleteInstitution(req.params.id, req);
    return ApiResponse.ok(res, 'Institution deleted', result);
  })
);

router.post(
  '/:institutionId/departments',
  createDepartmentValidator,
  validate,
  asyncHandler(async (req, res) => {
    const department = await institutionService.addDepartment(req.params.institutionId, req.body, req);
    return ApiResponse.created(res, 'Department added', { department });
  })
);

module.exports = router;

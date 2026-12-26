'use strict';

const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/ApiResponse');
const institutionService = require('../services/institutionService');

const listPublic = asyncHandler(async (_req, res) => {
  const institutions = await institutionService.listInstitutions({ verifiedOnly: true });
  return ApiResponse.ok(res, 'Verified institutions retrieved', { institutions });
});

const listAll = asyncHandler(async (_req, res) => {
  const institutions = await institutionService.listInstitutions({ verifiedOnly: false });
  return ApiResponse.ok(res, 'All institutions retrieved', { institutions });
});

const getById = asyncHandler(async (req, res) => {
  const institution = await institutionService.getInstitutionById(req.params.id);
  return ApiResponse.ok(res, 'Institution retrieved', { institution });
});

const create = asyncHandler(async (req, res) => {
  const institution = await institutionService.createInstitution(req.body, req);
  return ApiResponse.created(res, 'Institution created', { institution });
});

const update = asyncHandler(async (req, res) => {
  const institution = await institutionService.updateInstitution(req.params.id, req.body, req);
  return ApiResponse.ok(res, 'Institution updated', { institution });
});

const remove = asyncHandler(async (req, res) => {
  const result = await institutionService.deleteInstitution(req.params.id, req);
  return ApiResponse.ok(res, 'Institution deleted', result);
});

const addDepartment = asyncHandler(async (req, res) => {
  const department = await institutionService.addDepartment(req.params.institutionId, req.body, req);
  return ApiResponse.created(res, 'Department added', { department });
});

const listVerifications = asyncHandler(async (req, res) => {
  const verifications = await institutionService.listVerifications({
    institutionId: req.query.institutionId ? Number(req.query.institutionId) : undefined,
    status: req.query.status || undefined,
  });
  return ApiResponse.ok(res, 'Student verification records retrieved', { verifications });
});

const createVerification = asyncHandler(async (req, res) => {
  const verification = await institutionService.createVerification(req.body, req);
  return ApiResponse.created(res, 'Verification record created', { verification });
});

const updateVerification = asyncHandler(async (req, res) => {
  const verification = await institutionService.updateVerificationStatus(req.params.id, req.body, req);
  return ApiResponse.ok(res, 'Verification status updated', { verification });
});

module.exports = {
  listPublic,
  listAll,
  getById,
  create,
  update,
  remove,
  addDepartment,
  listVerifications,
  createVerification,
  updateVerification,
};

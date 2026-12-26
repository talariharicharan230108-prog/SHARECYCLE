'use strict';

const { body, param } = require('express-validator');

const idParamValidator = [
  param('id').isInt({ min: 1 }).withMessage('Invalid numeric ID').toInt(),
];

const createInstitutionValidator = [
  body('code')
    .trim()
    .notEmpty()
    .isLength({ min: 2, max: 30 })
    .matches(/^[A-Za-z0-9_-]+$/)
    .withMessage('Institution code may only contain letters, numbers, underscores, and hyphens')
    .toUpperCase(),
  body('name').trim().notEmpty().isLength({ min: 3, max: 150 }),
  body('emailDomain')
    .trim()
    .notEmpty()
    .matches(/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/)
    .withMessage('Provide a valid domain such as campus.edu')
    .toLowerCase(),
  body('city').trim().notEmpty().isLength({ min: 2, max: 80 }),
  body('state').trim().notEmpty().isLength({ min: 2, max: 80 }),
  body('isVerified').optional().isBoolean().toBoolean(),
];

const updateInstitutionValidator = [
  ...idParamValidator,
  body('name').optional().trim().isLength({ min: 3, max: 150 }),
  body('emailDomain')
    .optional()
    .trim()
    .matches(/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/)
    .toLowerCase(),
  body('city').optional().trim().isLength({ min: 2, max: 80 }),
  body('state').optional().trim().isLength({ min: 2, max: 80 }),
  body('isVerified').optional().isBoolean().toBoolean(),
];

const createDepartmentValidator = [
  param('institutionId').isInt({ min: 1 }).toInt(),
  body('code')
    .trim()
    .notEmpty()
    .isLength({ min: 2, max: 20 })
    .matches(/^[A-Za-z0-9_-]+$/)
    .toUpperCase(),
  body('name').trim().notEmpty().isLength({ min: 2, max: 120 }),
];

const createVerificationValidator = [
  body('institutionId').isInt({ min: 1 }).toInt(),
  body('departmentId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
  body('studentRollNumber').trim().notEmpty().isLength({ min: 2, max: 40 }).toUpperCase(),
  body('institutionalEmail').trim().isEmail().normalizeEmail({ gmail_remove_dots: false }),
  body('verificationStatus').optional().isIn(['VERIFIED', 'PENDING', 'REVOKED']),
  body('notes').optional().trim().isLength({ max: 300 }),
];

const updateVerificationValidator = [
  ...idParamValidator,
  body('verificationStatus').isIn(['VERIFIED', 'PENDING', 'REVOKED']),
  body('notes').optional().trim().isLength({ max: 300 }),
];

module.exports = {
  idParamValidator,
  createInstitutionValidator,
  updateInstitutionValidator,
  createDepartmentValidator,
  createVerificationValidator,
  updateVerificationValidator,
};

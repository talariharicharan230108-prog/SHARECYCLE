'use strict';

const { body } = require('express-validator');
const { ACCOUNT_STATUS } = require('../constants');

const updateProfileValidator = [
  body('fullName')
    .optional()
    .trim()
    .isLength({ min: 2, max: 80 })
    .withMessage('Full name must be between 2 and 80 characters'),
  body('phone')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .matches(/^[+\d\s()-]{7,20}$/)
    .withMessage('Invalid phone number format'),
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 400 })
    .withMessage('Bio cannot exceed 400 characters'),
  body('yearOfStudy')
    .optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 1, max: 6 })
    .withMessage('Year of study must be between 1 and 6')
    .toInt(),
  body('departmentCode')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ min: 2, max: 20 })
    .toUpperCase(),
  body('studentRollNumber')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ min: 2, max: 40 })
    .toUpperCase(),
  // Guard against privilege escalation or reputation tampering
  body('role').not().exists().withMessage('Role cannot be modified'),
  body('trustScore').not().exists().withMessage('Trust score cannot be modified directly'),
  body('trustBreakdown').not().exists().withMessage('Trust breakdown cannot be modified directly'),
  body('accountStatus').not().exists().withMessage('Account status cannot be modified here'),
  body('isInstitutionVerified').not().exists().withMessage('Verification status cannot be modified directly'),
];

const updateAccountStatusValidator = [
  body('accountStatus')
    .notEmpty()
    .withMessage('accountStatus is required')
    .isIn(Object.values(ACCOUNT_STATUS))
    .withMessage(`accountStatus must be one of: ${Object.values(ACCOUNT_STATUS).join(', ')}`),
  body('reason')
    .optional()
    .trim()
    .isLength({ max: 400 })
    .withMessage('Reason cannot exceed 400 characters'),
];

module.exports = {
  updateProfileValidator,
  updateAccountStatusValidator,
};

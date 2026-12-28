'use strict';

const { body, param, query } = require('express-validator');
const {
  ACCOUNT_STATUS,
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  ITEM_STATUS,
  DEFAULT_MAX_BORROW_DAYS,
} = require('../constants');

const PASSWORD_POLICY_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,72}$/;

// ---- Common ----
const validateObjectIdParam = (name = 'id') =>
  param(name).isMongoId().withMessage(`Invalid ${name} format`);

const validatePaginationQuery = [
  query('page').optional().isInt({ min: 1, max: 10000 }).withMessage('page must be a positive integer').toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100').toInt(),
];

const intIdParamValidator = [
  param('id').isInt({ min: 1 }).withMessage('Invalid numeric ID').toInt(),
];

// ---- Auth ----
const registerValidator = [
  body('fullName').trim().notEmpty().withMessage('Full name is required').isLength({ min: 2, max: 80 }),
  body('email').trim().notEmpty().isEmail().withMessage('Valid email is required').normalizeEmail({ gmail_remove_dots: false }).isLength({ max: 120 }),
  body('password')
    .notEmpty()
    .matches(PASSWORD_POLICY_REGEX)
    .withMessage('Password must be 8-72 chars with uppercase, lowercase, digit, and special character'),
  body('institutionCode').optional({ nullable: true, checkFalsy: true }).trim().isLength({ min: 2, max: 30 }).toUpperCase(),
  body('departmentCode').optional({ nullable: true, checkFalsy: true }).trim().isLength({ min: 2, max: 20 }).toUpperCase(),
  body('studentRollNumber').optional({ nullable: true, checkFalsy: true }).trim().isLength({ min: 2, max: 40 }).toUpperCase(),
  body('yearOfStudy').optional({ nullable: true, checkFalsy: true }).isInt({ min: 1, max: 6 }).toInt(),
  body('phone').optional({ nullable: true, checkFalsy: true }).trim().matches(/^[+\d\s()-]{7,20}$/),
  // Prevent client-supplied privilege escalation
  body('role').not().exists().withMessage('Role cannot be specified during registration'),
  body('accountStatus').not().exists().withMessage('Account status cannot be specified'),
];

const loginValidator = [
  body('email').trim().notEmpty().isEmail().withMessage('Valid email is required').normalizeEmail({ gmail_remove_dots: false }),
  body('password').notEmpty().withMessage('Password is required').isLength({ max: 128 }),
];

const updateAccountStatusValidator = [
  body('accountStatus').notEmpty().isIn(Object.values(ACCOUNT_STATUS)),
  body('reason').optional().trim().isLength({ max: 400 }),
];

// ---- SQLite Institutions / Departments / Verifications ----
const createInstitutionValidator = [
  body('code').trim().notEmpty().isLength({ min: 2, max: 30 }).matches(/^[A-Za-z0-9_-]+$/).toUpperCase(),
  body('name').trim().notEmpty().isLength({ min: 3, max: 150 }),
  body('emailDomain').trim().notEmpty().matches(/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/).toLowerCase(),
  body('city').trim().notEmpty().isLength({ min: 2, max: 80 }),
  body('state').trim().notEmpty().isLength({ min: 2, max: 80 }),
  body('isVerified').optional().isBoolean().toBoolean(),
];

const updateInstitutionValidator = [
  ...intIdParamValidator,
  body('name').optional().trim().isLength({ min: 3, max: 150 }),
  body('emailDomain').optional().trim().matches(/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/).toLowerCase(),
  body('city').optional().trim().isLength({ min: 2, max: 80 }),
  body('state').optional().trim().isLength({ min: 2, max: 80 }),
  body('isVerified').optional().isBoolean().toBoolean(),
];

const createDepartmentValidator = [
  param('institutionId').isInt({ min: 1 }).toInt(),
  body('code').trim().notEmpty().isLength({ min: 2, max: 20 }).matches(/^[A-Za-z0-9_-]+$/).toUpperCase(),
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
  ...intIdParamValidator,
  body('verificationStatus').isIn(['VERIFIED', 'PENDING', 'REVOKED']),
  body('notes').optional().trim().isLength({ max: 300 }),
];

// ---- Items ----
const validateTagsField = (val) => {
  if (Array.isArray(val)) return val.length <= 10;
  if (typeof val === 'string') return val.split(',').filter(Boolean).length <= 10;
  return false;
};

const createItemValidator = [
  body('title').trim().notEmpty().isLength({ min: 3, max: 100 }),
  body('description').trim().notEmpty().isLength({ min: 10, max: 1500 }),
  body('category').notEmpty().isIn(ITEM_CATEGORIES),
  body('condition').notEmpty().isIn(ITEM_CONDITIONS),
  body('pickupLocation').optional().trim().isLength({ max: 150 }),
  body('maxBorrowDays').optional().isInt({ min: 1, max: DEFAULT_MAX_BORROW_DAYS }).toInt(),
  body('tags').optional().custom(validateTagsField).withMessage('Maximum 10 tags allowed'),
  body('owner').not().exists().withMessage('Owner is derived from the authenticated user'),
];

const updateItemValidator = [
  body('title').optional().trim().isLength({ min: 3, max: 100 }),
  body('description').optional().trim().isLength({ min: 10, max: 1500 }),
  body('category').optional().isIn(ITEM_CATEGORIES),
  body('condition').optional().isIn(ITEM_CONDITIONS),
  body('pickupLocation').optional().trim().isLength({ max: 150 }),
  body('maxBorrowDays').optional().isInt({ min: 1, max: DEFAULT_MAX_BORROW_DAYS }).toInt(),
  body('isAvailable').optional().isBoolean().toBoolean(),
  body('tags').optional().custom(validateTagsField).withMessage('Maximum 10 tags allowed'),
  body('owner').not().exists().withMessage('Owner cannot be reassigned'),
];

const listItemsQueryValidator = [
  query('search').optional().trim().isLength({ max: 100 }),
  query('category').optional().isIn([...ITEM_CATEGORIES, '']),
  query('condition').optional().isIn([...ITEM_CONDITIONS, '']),
  query('status').optional().isIn([...Object.values(ITEM_STATUS), '']),
  query('available').optional().isIn(['true', 'false', '']),
  query('institutionCode').optional().trim().isLength({ max: 30 }),
  query('sort').optional().isIn(['newest', 'oldest', 'popular', 'title_asc', 'title_desc', '']),
  query('page').optional().isInt({ min: 1, max: 10000 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt(),
];

// ---- Borrow Requests ----
const createBorrowRequestValidator = [
  body('itemId').notEmpty().isMongoId().withMessage('Invalid itemId format'),
  body('startDate').notEmpty().isISO8601().withMessage('startDate must be ISO-8601'),
  body('endDate').notEmpty().isISO8601().withMessage('endDate must be ISO-8601'),
  body('message').optional().trim().isLength({ max: 500 }),
];

const decisionNoteValidator = [
  body('decisionNote').optional().trim().isLength({ max: 400 }),
];

const approveBorrowRequestValidator = [
  body('decisionNote').optional().trim().isLength({ max: 400 }),
  body('ownerPhone')
    .trim()
    .notEmpty()
    .withMessage('Owner mobile number is required to approve a request')
    .matches(/^[+\d\s()-]{7,20}$/)
    .withMessage('Please enter a valid mobile number (digits, optional +, spaces, or dashes)')
    .custom((value) => {
      const digits = value.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 15) {
        throw new Error('Mobile number must contain between 10 and 15 digits');
      }
      return true;
    }),
];

// ---- Transactions ----
const handoverValidator = [
  body('conditionAtHandover').notEmpty().isIn(ITEM_CONDITIONS),
  body('handoverNotes').optional().trim().isLength({ max: 400 }),
];

const requestReturnValidator = [
  body('returnNotes').optional().trim().isLength({ max: 400 }),
];

const confirmReturnValidator = [
  body('conditionAtReturn').notEmpty().isIn(ITEM_CONDITIONS),
  body('returnNotes').optional().trim().isLength({ max: 400 }),
];

module.exports = {
  validateObjectIdParam,
  validatePaginationQuery,
  intIdParamValidator,
  registerValidator,
  loginValidator,
  updateAccountStatusValidator,
  createInstitutionValidator,
  updateInstitutionValidator,
  createDepartmentValidator,
  createVerificationValidator,
  updateVerificationValidator,
  createItemValidator,
  updateItemValidator,
  listItemsQueryValidator,
  createBorrowRequestValidator,
  decisionNoteValidator,
  approveBorrowRequestValidator,
  handoverValidator,
  requestReturnValidator,
  confirmReturnValidator,
};

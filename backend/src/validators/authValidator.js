'use strict';

const { body } = require('express-validator');

const PASSWORD_POLICY_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,72}$/;

const registerValidator = [
  body('fullName')
    .trim()
    .notEmpty()
    .withMessage('Full name is required')
    .isLength({ min: 2, max: 80 })
    .withMessage('Full name must be between 2 and 80 characters'),
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please enter a valid email address')
    .normalizeEmail({ gmail_remove_dots: false })
    .isLength({ max: 120 }),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .matches(PASSWORD_POLICY_REGEX)
    .withMessage(
      'Password must be 8-72 characters and include uppercase, lowercase, a number, and a special character'
    ),
  body('institutionCode')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ min: 2, max: 30 })
    .withMessage('Institution code must be 2-30 characters')
    .toUpperCase(),
  body('departmentCode')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ min: 2, max: 20 })
    .withMessage('Department code must be 2-20 characters')
    .toUpperCase(),
  body('studentRollNumber')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ min: 2, max: 40 })
    .withMessage('Student roll number must be 2-40 characters')
    .toUpperCase(),
  body('yearOfStudy')
    .optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 1, max: 6 })
    .withMessage('Year of study must be between 1 and 6')
    .toInt(),
  body('phone')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .matches(/^[+\d\s()-]{7,20}$/)
    .withMessage('Please enter a valid phone number'),
  // Explicitly block clients from sending privileged fields
  body('role').not().exists().withMessage('Role cannot be specified during registration'),
  body('trustScore').not().exists().withMessage('Trust score is computed by the server'),
  body('accountStatus').not().exists().withMessage('Account status cannot be specified'),
];

const loginValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please enter a valid email address')
    .normalizeEmail({ gmail_remove_dots: false }),
  body('password').notEmpty().withMessage('Password is required').isLength({ max: 128 }),
];

module.exports = {
  registerValidator,
  loginValidator,
};

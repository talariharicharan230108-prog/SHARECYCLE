'use strict';

const { body } = require('express-validator');
const { ITEM_CONDITIONS } = require('../constants');

const handoverValidator = [
  body('conditionAtHandover')
    .notEmpty()
    .withMessage('conditionAtHandover is required')
    .isIn(ITEM_CONDITIONS)
    .withMessage(`conditionAtHandover must be one of: ${ITEM_CONDITIONS.join(', ')}`),
  body('handoverNotes')
    .optional()
    .trim()
    .isLength({ max: 400 })
    .withMessage('handoverNotes cannot exceed 400 characters'),
];

const requestReturnValidator = [
  body('returnNotes')
    .optional()
    .trim()
    .isLength({ max: 400 })
    .withMessage('returnNotes cannot exceed 400 characters'),
];

const confirmReturnValidator = [
  body('conditionAtReturn')
    .notEmpty()
    .withMessage('conditionAtReturn is required')
    .isIn(ITEM_CONDITIONS)
    .withMessage(`conditionAtReturn must be one of: ${ITEM_CONDITIONS.join(', ')}`),
  body('returnNotes')
    .optional()
    .trim()
    .isLength({ max: 400 })
    .withMessage('returnNotes cannot exceed 400 characters'),
];

module.exports = {
  handoverValidator,
  requestReturnValidator,
  confirmReturnValidator,
};

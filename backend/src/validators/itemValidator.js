'use strict';

const { body, query } = require('express-validator');
const {
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  ITEM_STATUS,
  DEFAULT_MAX_BORROW_DAYS,
} = require('../constants');

const createItemValidator = [
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Item title is required')
    .isLength({ min: 3, max: 100 })
    .withMessage('Title must be between 3 and 100 characters'),
  body('description')
    .trim()
    .notEmpty()
    .withMessage('Description is required')
    .isLength({ min: 10, max: 1500 })
    .withMessage('Description must be between 10 and 1500 characters'),
  body('category')
    .notEmpty()
    .withMessage('Category is required')
    .isIn(ITEM_CATEGORIES)
    .withMessage(`Category must be one of: ${ITEM_CATEGORIES.join(', ')}`),
  body('condition')
    .notEmpty()
    .withMessage('Condition is required')
    .isIn(ITEM_CONDITIONS)
    .withMessage(`Condition must be one of: ${ITEM_CONDITIONS.join(', ')}`),
  body('pickupLocation')
    .optional()
    .trim()
    .isLength({ max: 150 })
    .withMessage('Pickup location cannot exceed 150 characters'),
  body('maxBorrowDays')
    .optional()
    .isInt({ min: 1, max: DEFAULT_MAX_BORROW_DAYS })
    .withMessage(`maxBorrowDays must be between 1 and ${DEFAULT_MAX_BORROW_DAYS}`)
    .toInt(),
  body('tags')
    .optional()
    .custom((val) => {
      if (Array.isArray(val)) return val.length <= 10;
      if (typeof val === 'string') return val.split(',').filter(Boolean).length <= 10;
      return false;
    })
    .withMessage('Tags must be a comma-separated string or array with at most 10 items'),
  body('owner').not().exists().withMessage('Owner is derived from the authenticated user'),
];

const updateItemValidator = [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 3, max: 100 })
    .withMessage('Title must be between 3 and 100 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ min: 10, max: 1500 })
    .withMessage('Description must be between 10 and 1500 characters'),
  body('category')
    .optional()
    .isIn(ITEM_CATEGORIES)
    .withMessage(`Category must be one of: ${ITEM_CATEGORIES.join(', ')}`),
  body('condition')
    .optional()
    .isIn(ITEM_CONDITIONS)
    .withMessage(`Condition must be one of: ${ITEM_CONDITIONS.join(', ')}`),
  body('pickupLocation')
    .optional()
    .trim()
    .isLength({ max: 150 }),
  body('maxBorrowDays')
    .optional()
    .isInt({ min: 1, max: DEFAULT_MAX_BORROW_DAYS })
    .toInt(),
  body('isAvailable')
    .optional()
    .isBoolean()
    .withMessage('isAvailable must be a boolean')
    .toBoolean(),
  body('tags')
    .optional()
    .custom((val) => {
      if (Array.isArray(val)) return val.length <= 10;
      if (typeof val === 'string') return val.split(',').filter(Boolean).length <= 10;
      return false;
    })
    .withMessage('Maximum 10 tags allowed'),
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

module.exports = {
  createItemValidator,
  updateItemValidator,
  listItemsQueryValidator,
};

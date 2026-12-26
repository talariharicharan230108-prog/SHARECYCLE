'use strict';

const express = require('express');
const { ApiResponse, asyncHandler } = require('../utils/helpers');
const itemService = require('../services/itemService');
const { authenticate } = require('../middleware/auth');
const { uploadLimiter } = require('../middleware/security');
const validate = require('../middleware/validate');
const createImageUploadGuard = require('../middleware/uploadGuard');
const { itemImageUpload } = require('../config/upload');
const config = require('../config/env');
const {
  validateObjectIdParam,
  createItemValidator,
  updateItemValidator,
  listItemsQueryValidator,
} = require('../validators');

const router = express.Router();
const guardItemImages = createImageUploadGuard(
  itemImageUpload,
  'images',
  config.uploads.maxItemImages
);

router.get(
  '/',
  listItemsQueryValidator,
  validate,
  asyncHandler(async (req, res) => {
    const { items, pagination } = await itemService.listItems(req.query);
    res.setHeader('X-Total-Count', String(pagination.total));
    return ApiResponse.ok(res, 'Items retrieved successfully', { items }, pagination);
  })
);

// Declared before /:id
router.get(
  '/my-items',
  authenticate,
  asyncHandler(async (req, res) => {
    const { items, pagination } = await itemService.listMyItems(req.user._id, req.query);
    return ApiResponse.ok(res, 'Your listed items retrieved', { items }, pagination);
  })
);

router.get(
  '/:id',
  validateObjectIdParam('id'),
  validate,
  asyncHandler(async (req, res) => {
    const item = await itemService.getItemById(req.params.id);
    return ApiResponse.ok(res, 'Item details retrieved', { item });
  })
);

router.post(
  '/',
  authenticate,
  uploadLimiter,
  guardItemImages,
  createItemValidator,
  validate,
  asyncHandler(async (req, res) => {
    const item = await itemService.createItem(req.body, req.files || [], req.user, req);
    return ApiResponse.created(res, 'Item listed successfully', { item });
  })
);

router.patch(
  '/:id',
  authenticate,
  uploadLimiter,
  validateObjectIdParam('id'),
  guardItemImages,
  updateItemValidator,
  validate,
  asyncHandler(async (req, res) => {
    const item = await itemService.updateItem(req.params.id, req.body, req.files || [], req.user, req);
    return ApiResponse.ok(res, 'Item updated successfully', { item });
  })
);

router.delete(
  '/:id',
  authenticate,
  validateObjectIdParam('id'),
  validate,
  asyncHandler(async (req, res) => {
    const result = await itemService.deleteItem(req.params.id, req.user, req);
    return ApiResponse.ok(res, 'Item removed successfully', result);
  })
);

module.exports = router;

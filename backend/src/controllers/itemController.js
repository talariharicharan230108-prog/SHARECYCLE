'use strict';

const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/ApiResponse');
const itemService = require('../services/itemService');

const createItem = asyncHandler(async (req, res) => {
  const item = await itemService.createItem(req.body, req.files || [], req.user, req);
  return ApiResponse.created(res, 'Item listed successfully', { item });
});

const listItems = asyncHandler(async (req, res) => {
  const { items, pagination } = await itemService.listItems(req.query);
  res.setHeader('X-Total-Count', String(pagination.total));
  return ApiResponse.ok(res, 'Items retrieved successfully', { items }, pagination);
});

const listMyItems = asyncHandler(async (req, res) => {
  const { items, pagination } = await itemService.listMyItems(req.user._id, req.query);
  return ApiResponse.ok(res, 'Your listed items retrieved', { items }, pagination);
});

const getItemById = asyncHandler(async (req, res) => {
  const item = await itemService.getItemById(req.params.id);
  return ApiResponse.ok(res, 'Item details retrieved', { item });
});

const updateItem = asyncHandler(async (req, res) => {
  const item = await itemService.updateItem(req.params.id, req.body, req.files || [], req.user, req);
  return ApiResponse.ok(res, 'Item updated successfully', { item });
});

const deleteItem = asyncHandler(async (req, res) => {
  const result = await itemService.deleteItem(req.params.id, req.user, req);
  return ApiResponse.ok(res, 'Item removed successfully', result);
});

module.exports = {
  createItem,
  listItems,
  listMyItems,
  getItemById,
  updateItem,
  deleteItem,
};

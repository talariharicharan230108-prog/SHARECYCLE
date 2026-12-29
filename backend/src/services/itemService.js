'use strict';

const path = require('path');
const { Item, BorrowRequest, Transaction } = require('../models');
const {
  ApiError,
  escapeRegex,
  parsePagination,
  parseSort,
  buildPaginationMeta,
  safeUnlinkMany,
} = require('../utils/helpers');
const { assertOwnerOrAdmin } = require('../middleware/auth');
const { logAudit } = require('./auditService');
const config = require('../config/env');
const { ITEMS_UPLOAD_DIR } = require('../config/upload');
const {
  ITEM_STATUS,
  ACTIVE_RESERVATION_STATUSES,
  BORROW_REQUEST_STATUS,
  AUDIT_ACTIONS,
} = require('../constants');

const ITEM_SORT_MAP = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  popular: { borrowCount: -1, createdAt: -1 },
  title_asc: { title: 1 },
  title_desc: { title: -1 },
};

function normalizeTags(rawTags) {
  if (!rawTags) return [];
  const list = Array.isArray(rawTags) ? rawTags : String(rawTags).split(',');
  return [...new Set(list.map((t) => String(t).trim().toLowerCase()).filter(Boolean))].slice(0, 10);
}

function buildImageDocs(files = []) {
  return files.map((file) => ({
    filename: file.filename,
    originalName: String(file.originalname || 'image').slice(0, 200),
    mimeType: file.verifiedMimeType || file.mimetype,
    sizeBytes: file.size,
    url: `${config.apiPrefix}/files/items/${file.filename}`,
  }));
}

async function createItem(payload, files, user, req = null) {
  const images = buildImageDocs(files);
  const item = await Item.create({
    owner: user._id,
    title: payload.title,
    description: payload.description,
    category: payload.category,
    condition: payload.condition,
    images,
    pickupLocation: payload.pickupLocation || 'Campus Library / Mutual Point',
    tags: normalizeTags(payload.tags),
    maxBorrowDays: payload.maxBorrowDays || 14,
    institutionCode: user.institutionCode || null,
    isAvailable: true,
    status: ITEM_STATUS.AVAILABLE,
  });

  await logAudit({
    actor: user._id,
    actorRole: user.role,
    action: AUDIT_ACTIONS.ITEM_CREATED,
    resourceType: 'ITEM',
    resourceId: item._id,
    metadata: { title: item.title, category: item.category, imageCount: images.length },
    req,
  });

  return item.populate('owner', 'fullName institutionCode departmentCode isInstitutionVerified');
}

async function listItems(query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 12, maxLimit: 50 });
  const sort = parseSort(query.sort, ITEM_SORT_MAP, { createdAt: -1 });
  const filter = { deletedAt: null };

  if (query.category) filter.category = query.category;
  if (query.condition) filter.condition = query.condition;
  if (query.status) filter.status = query.status;
  if (query.available === 'true') {
    filter.isAvailable = true;
    filter.status = ITEM_STATUS.AVAILABLE;
  } else if (query.available === 'false') {
    filter.isAvailable = false;
  }
  if (query.institutionCode) filter.institutionCode = String(query.institutionCode).toUpperCase();
  if (query.search && query.search.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), 'i');
    filter.$or = [{ title: regex }, { description: regex }, { tags: regex }];
  }

  const [items, total] = await Promise.all([
    Item.find(filter)
      .populate('owner', 'fullName institutionCode departmentCode isInstitutionVerified')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Item.countDocuments(filter),
  ]);

  return { items, pagination: buildPaginationMeta(total, page, limit) };
}

async function listMyItems(ownerId, query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 20, maxLimit: 50 });
  const filter = { owner: ownerId, deletedAt: null };
  if (query.status) filter.status = query.status;

  const [items, total] = await Promise.all([
    Item.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Item.countDocuments(filter),
  ]);

  return { items, pagination: buildPaginationMeta(total, page, limit) };
}

async function getItemById(itemId) {
  const item = await Item.findOne({ _id: itemId, deletedAt: null })
    .populate('owner', 'fullName institutionCode departmentCode yearOfStudy isInstitutionVerified')
    .lean();
  if (!item) throw ApiError.notFound('Item not found');

  const activeBookings = await Transaction.find({
    item: itemId,
    status: { $in: ACTIVE_RESERVATION_STATUSES },
  })
    .select('startDate expectedReturnDate status')
    .sort({ startDate: 1 })
    .lean();

  return {
    ...item,
    bookedRanges: activeBookings.map((b) => ({
      startDate: b.startDate,
      endDate: b.expectedReturnDate,
      status: b.status,
    })),
  };
}

async function updateItem(itemId, payload, files, user, req = null) {
  const item = await Item.findOne({ _id: itemId, deletedAt: null });
  if (!item) {
    if (files?.length) await safeUnlinkMany(files);
    throw ApiError.notFound('Item not found');
  }

  try {
    assertOwnerOrAdmin(item.owner, user, 'Only the item owner or an admin can edit this listing');
  } catch (err) {
    if (files?.length) await safeUnlinkMany(files);
    throw err;
  }

  const allowedFields = ['title', 'description', 'category', 'condition', 'pickupLocation', 'maxBorrowDays'];
  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(payload, field)) item[field] = payload[field];
  }
  if (Object.prototype.hasOwnProperty.call(payload, 'tags')) item.tags = normalizeTags(payload.tags);

  if (Object.prototype.hasOwnProperty.call(payload, 'isAvailable')) {
    if (!payload.isAvailable) {
      item.isAvailable = false;
      if (item.status === ITEM_STATUS.AVAILABLE) item.status = ITEM_STATUS.UNAVAILABLE;
    } else {
      const hasActiveTxn = await Transaction.exists({
        item: item._id,
        status: { $in: ACTIVE_RESERVATION_STATUSES },
      });
      if (hasActiveTxn) {
        throw ApiError.conflict('Cannot mark item available while it has an active transaction.');
      }
      item.isAvailable = true;
      item.status = ITEM_STATUS.AVAILABLE;
    }
  }

  if (files?.length) {
    if (item.images.length + files.length > 5) {
      await safeUnlinkMany(files);
      throw ApiError.badRequest(`Maximum 5 images per item (currently ${item.images.length}).`);
    }
    item.images.push(...buildImageDocs(files));
  }

  await item.save();
  await logAudit({
    actor: user._id,
    actorRole: user.role,
    action: AUDIT_ACTIONS.ITEM_UPDATED,
    resourceType: 'ITEM',
    resourceId: item._id,
    metadata: { updatedFields: Object.keys(payload), addedImages: files?.length || 0 },
    req,
  });

  return item.populate('owner', 'fullName institutionCode departmentCode isInstitutionVerified');
}

async function deleteItem(itemId, user, req = null) {
  const item = await Item.findOne({ _id: itemId, deletedAt: null });
  if (!item) throw ApiError.notFound('Item not found');

  assertOwnerOrAdmin(item.owner, user, 'Only the item owner or an admin can delete this listing');

  const activeTxn = await Transaction.exists({
    item: item._id,
    status: { $in: ACTIVE_RESERVATION_STATUSES },
  });
  if (activeTxn) {
    throw ApiError.conflict('Cannot delete an item with an active borrowing transaction.', 'ITEM_IN_USE');
  }

  item.deletedAt = new Date();
  item.isAvailable = false;
  item.status = ITEM_STATUS.ARCHIVED;
  await item.save();

  await BorrowRequest.updateMany(
    { item: item._id, status: BORROW_REQUEST_STATUS.PENDING },
    {
      $set: {
        status: BORROW_REQUEST_STATUS.CANCELLED,
        decisionNote: 'Listing removed by owner.',
        decidedAt: new Date(),
        decidedBy: user._id,
      },
    }
  );

  await safeUnlinkMany((item.images || []).map((img) => path.join(ITEMS_UPLOAD_DIR, img.filename)));

  await logAudit({
    actor: user._id,
    actorRole: user.role,
    action: AUDIT_ACTIONS.ITEM_DELETED,
    resourceType: 'ITEM',
    resourceId: item._id,
    metadata: { title: item.title },
    req,
  });

  return { deletedItemId: item._id };
}

async function syncItemAvailability(itemId, session = null) {
  const options = session ? { session } : {};
  const item = await Item.findById(itemId, null, options);
  if (!item || item.deletedAt) return null;

  const activeTxns = await Transaction.find(
    { item: itemId, status: { $in: ACTIVE_RESERVATION_STATUSES } },
    'status',
    options
  ).lean();

  if (activeTxns.some((t) => ['BORROWED', 'RETURN_REQUESTED', 'OVERDUE', 'DISPUTED'].includes(t.status))) {
    item.status = ITEM_STATUS.BORROWED;
    item.isAvailable = false;
  } else if (activeTxns.some((t) => t.status === 'APPROVED')) {
    item.status = ITEM_STATUS.RESERVED;
    item.isAvailable = false;
  } else if (item.status !== ITEM_STATUS.UNAVAILABLE) {
    item.status = ITEM_STATUS.AVAILABLE;
    item.isAvailable = true;
  }

  await item.save(options);
  return item;
}

module.exports = {
  createItem,
  listItems,
  listMyItems,
  getItemById,
  updateItem,
  deleteItem,
  syncItemAvailability,
};

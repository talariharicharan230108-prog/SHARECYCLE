'use strict';

const { Notification } = require('../models');
const ApiError = require('../utils/ApiError');
const { parsePagination, buildPaginationMeta } = require('../utils/queryUtils');
const logger = require('../config/logger');

async function createNotification({
  recipient,
  type,
  title,
  message,
  resourceType = null,
  resourceId = null,
}) {
  try {
    return await Notification.create({
      recipient,
      type,
      title,
      message,
      resourceType,
      resourceId,
    });
  } catch (err) {
    logger.error('Failed to create notification', {
      recipient: String(recipient),
      type,
      error: err.message,
    });
    return null;
  }
}

async function createManyNotifications(items = []) {
  if (!items.length) return [];
  try {
    return await Notification.insertMany(items, { ordered: false });
  } catch (err) {
    logger.error('Failed to batch-create notifications', { error: err.message });
    return [];
  }
}

async function listUserNotifications(userId, query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = { recipient: userId };

  if (query.unreadOnly === 'true' || query.isRead === 'false') {
    filter.isRead = false;
  } else if (query.isRead === 'true') {
    filter.isRead = true;
  }

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: userId, isRead: false }),
  ]);

  return {
    notifications,
    unreadCount,
    pagination: buildPaginationMeta(total, page, limit),
  };
}

async function markAsRead(notificationId, userId) {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipient: userId },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  );

  if (!notification) {
    throw ApiError.notFound('Notification not found');
  }
  return notification;
}

async function markAllAsRead(userId) {
  const result = await Notification.updateMany(
    { recipient: userId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return { modifiedCount: result.modifiedCount };
}

module.exports = {
  createNotification,
  createManyNotifications,
  listUserNotifications,
  markAsRead,
  markAllAsRead,
};

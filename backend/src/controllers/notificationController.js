'use strict';

const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/ApiResponse');
const notificationService = require('../services/notificationService');

const listNotifications = asyncHandler(async (req, res) => {
  const result = await notificationService.listUserNotifications(req.user._id, req.query);
  return ApiResponse.ok(
    res,
    'Notifications retrieved',
    { notifications: result.notifications, unreadCount: result.unreadCount },
    result.pagination
  );
});

const markNotificationRead = asyncHandler(async (req, res) => {
  const notification = await notificationService.markAsRead(req.params.id, req.user._id);
  return ApiResponse.ok(res, 'Notification marked as read', { notification });
});

const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const result = await notificationService.markAllAsRead(req.user._id);
  return ApiResponse.ok(res, 'All notifications marked as read', result);
});

module.exports = {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
};

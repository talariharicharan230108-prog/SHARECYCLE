'use strict';

const express = require('express');
const notificationController = require('../controllers/notificationController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { validateObjectIdParam, validatePaginationQuery } = require('../validators/common');

const router = express.Router();

router.use(authenticate);

router.get('/', validatePaginationQuery, validate, notificationController.listNotifications);
router.patch('/read-all', notificationController.markAllNotificationsRead);
router.patch(
  '/:id/read',
  validateObjectIdParam('id'),
  validate,
  notificationController.markNotificationRead
);

module.exports = router;

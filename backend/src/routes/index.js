'use strict';

const express = require('express');
const { getMongoHealth } = require('../database/mongo');
const { getSqliteHealth } = require('../database/sqlite');

const router = express.Router();

router.get('/health', (_req, res) => {
  const mongo = getMongoHealth();
  const sqlite = getSqliteHealth();
  const healthy = mongo.status === 'connected' && sqlite.status === 'connected';
  res.status(healthy ? 200 : 503).json({
    success: healthy,
    service: 'ShareCycle API',
    timestamp: new Date().toISOString(),
    databases: { mongodb: mongo, sqlite },
  });
});

router.use('/auth', require('./authRoutes'));
router.use('/users', require('./userRoutes'));
router.use('/institutions', require('./institutionRoutes'));
router.use('/items', require('./itemRoutes'));
router.use('/borrow-requests', require('./borrowRoutes'));
router.use('/transactions', require('./transactionRoutes'));
router.use('/reviews', require('./reviewRoutes'));
router.use('/disputes', require('./disputeRoutes'));
router.use('/notifications', require('./notificationRoutes'));
router.use('/files', require('./fileRoutes'));
router.use('/admin', require('./adminRoutes'));

module.exports = router;

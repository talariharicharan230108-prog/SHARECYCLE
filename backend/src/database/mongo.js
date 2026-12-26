'use strict';

const mongoose = require('mongoose');
const config = require('../config/env');
const logger = require('../config/logger');

let supportsTransactions = false;

/**
 * Probes whether the connected MongoDB deployment supports multi-document
 * ACID transactions (Atlas, replica set, or mongos). Standalone local mongod
 * instances fall back cleanly to our atomic lock reservation strategy.
 */
async function detectTransactionSupport() {
  try {
    const admin = mongoose.connection.db.admin();
    const info = await admin.command({ hello: 1 });
    supportsTransactions = Boolean(info.setName || info.msg === 'isdbgrid');
  } catch (err) {
    logger.warn('Could not probe MongoDB replica set topology; disabling multi-doc transactions.', {
      error: err.message,
    });
    supportsTransactions = false;
  }
  return supportsTransactions;
}

async function connectMongo(uri = config.mongoUri) {
  mongoose.set('strictQuery', true);

  mongoose.connection.on('error', (err) => {
    logger.error('MongoDB connection error', { error: err.message });
  });

  mongoose.connection.on('disconnected', () => {
    if (!config.isTest) {
      logger.warn('MongoDB disconnected');
    }
  });

  await mongoose.connect(uri, {
    autoIndex: !config.isProduction,
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 20,
  });

  const txnEnabled = await detectTransactionSupport();
  logger.info('MongoDB connected', {
    database: mongoose.connection.name,
    transactionsSupported: txnEnabled,
  });

  return mongoose.connection;
}

async function disconnectMongo() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    supportsTransactions = false;
    logger.info('MongoDB disconnected cleanly');
  }
}

function isTransactionSupported() {
  return supportsTransactions;
}

function getMongoHealth() {
  const states = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };
  return {
    status: states[mongoose.connection.readyState] || 'unknown',
    transactionsSupported: supportsTransactions,
  };
}

module.exports = {
  connectMongo,
  disconnectMongo,
  isTransactionSupported,
  getMongoHealth,
};

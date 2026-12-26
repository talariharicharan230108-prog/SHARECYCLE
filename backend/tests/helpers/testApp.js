'use strict';

process.env.NODE_ENV = 'test';

const mongoose = require('mongoose');
const createApp = require('../../src/app');
const { connectMongo, disconnectMongo } = require('../../src/database/mongo');
const { connectSqlite, disconnectSqlite } = require('../../src/database/sqlite');

let mongoServer = null;

async function setupTestEnvironment() {
  let mongoUri = process.env.TEST_MONGO_URI;
  if (!mongoUri) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    mongoServer = await MongoMemoryServer.create();
    mongoUri = mongoServer.getUri();
  }
  await connectSqlite(':memory:');
  await connectMongo(mongoUri);
  return createApp();
}

async function clearMongoCollections() {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

async function teardownTestEnvironment() {
  await disconnectMongo();
  await disconnectSqlite();
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = null;
  }
}

module.exports = {
  setupTestEnvironment,
  clearMongoCollections,
  teardownTestEnvironment,
};

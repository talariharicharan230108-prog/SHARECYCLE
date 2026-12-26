'use strict';

const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parseIntWithDefault = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const parseList = (value, fallback = []) => {
  if (!value || typeof value !== 'string') return fallback;
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
};

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';
const isTest = NODE_ENV === 'test';

const jwtSecret =
  process.env.JWT_SECRET ||
  (isTest ? 'sharecycle-test-only-jwt-secret-key-at-least-32-chars' : '');

if (!jwtSecret || jwtSecret.length < 32) {
  if (isProduction) {
    throw new Error('FATAL: JWT_SECRET must be set and at least 32 characters long in production.');
  }
  if (!isTest) {
    console.warn(
      '[CONFIG WARNING] JWT_SECRET is missing or shorter than 32 chars. Copy .env.example to .env and set a strong secret.'
    );
  }
}

const config = Object.freeze({
  env: NODE_ENV,
  isProduction,
  isTest,
  port: parseIntWithDefault(process.env.PORT, 5000),
  apiPrefix: process.env.API_PREFIX || '/api',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/sharecycle',
  sqliteDbPath: path.resolve(
    __dirname,
    '../../',
    process.env.SQLITE_DB_PATH || './data/sharecycle_institutions.sqlite'
  ),
  logsDir: path.resolve(__dirname, '../../', process.env.LOG_DIR || './logs'),
  jwt: Object.freeze({
    secret: jwtSecret || 'dev-only-insecure-fallback-change-in-dot-env-immediately',
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    issuer: process.env.JWT_ISSUER || 'sharecycle-api',
    audience: process.env.JWT_AUDIENCE || 'sharecycle-client',
  }),
  bcryptSaltRounds: Math.min(Math.max(parseIntWithDefault(process.env.BCRYPT_SALT_ROUNDS, 10), 8), 14),
  corsOrigins: parseList(process.env.CORS_ORIGINS, [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:5000',
    'http://127.0.0.1:5000',
  ]),
  rateLimit: Object.freeze({
    windowMs: parseIntWithDefault(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
    maxRequests: parseIntWithDefault(process.env.RATE_LIMIT_MAX_REQUESTS, 300),
    authMaxRequests: parseIntWithDefault(process.env.AUTH_RATE_LIMIT_MAX_REQUESTS, 30),
  }),
  uploads: Object.freeze({
    rootDir: path.resolve(__dirname, '../../', process.env.UPLOAD_DIR || './uploads'),
    maxFileSizeBytes: parseIntWithDefault(process.env.MAX_FILE_SIZE_MB, 5) * 1024 * 1024,
    maxItemImages: parseIntWithDefault(process.env.MAX_ITEM_IMAGES, 5),
    maxDisputeImages: parseIntWithDefault(process.env.MAX_DISPUTE_IMAGES, 4),
  }),
  overdueJob: Object.freeze({
    enabled: String(process.env.OVERDUE_JOB_ENABLED ?? 'true').toLowerCase() === 'true',
    intervalMs: Math.max(parseIntWithDefault(process.env.OVERDUE_CHECK_INTERVAL_MINUTES, 15), 1) * 60 * 1000,
    reminderHoursBeforeDue: Math.max(parseIntWithDefault(process.env.REMINDER_HOURS_BEFORE_DUE, 24), 1),
  }),
  logLevel: process.env.LOG_LEVEL || (isTest ? 'error' : 'info'),
});

module.exports = config;

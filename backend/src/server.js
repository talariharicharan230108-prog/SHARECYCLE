'use strict';

const http = require('http');
const createApp = require('./app');
const config = require('./config/env');
const logger = require('./config/logger');
const { connectMongo, disconnectMongo } = require('./database/mongo');
const { connectSqlite, disconnectSqlite } = require('./database/sqlite');
const { startOverdueJob, stopOverdueJob } = require('./jobs/overdueJob');

let server = null;
let isShuttingDown = false;

async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info(`Received ${signal}. Starting graceful shutdown...`);

  if (server) {
    await new Promise((resolve) => {
      server.close(() => {
        logger.info('HTTP server closed');
        resolve();
      });
    });
  }

  stopOverdueJob();
  await Promise.allSettled([disconnectMongo(), disconnectSqlite()]);
  process.exit(0);
}

async function bootstrap() {
  try {
    await connectSqlite();
    await connectMongo();
    startOverdueJob();

    const app = createApp();
    server = http.createServer(app);

    server.listen(config.port, () => {
      logger.info('ShareCycle API running', {
        port: config.port,
        env: config.env,
        apiBase: `http://localhost:${config.port}${config.apiPrefix}`,
        demoUi: `http://localhost:${config.port}/app`,
      });
    });

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('unhandledRejection', (reason) => {
      logger.error('Unhandled Promise Rejection', { error: reason });
    });
    process.on('uncaughtException', (err) => {
      logger.error('Uncaught Exception — shutting down', { error: err });
      shutdown('UNCAUGHT_EXCEPTION');
    });
  } catch (err) {
    logger.error('Failed to bootstrap ShareCycle backend', { error: err });
    process.exit(1);
  }
}

bootstrap();

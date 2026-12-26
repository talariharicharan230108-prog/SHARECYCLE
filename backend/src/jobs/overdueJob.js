'use strict';

const config = require('../config/env');
const logger = require('../config/logger');
const { runOverdueScan } = require('../services/overdueService');

let timer = null;
let isRunning = false;

async function executeSafely() {
  if (isRunning) {
    logger.debug('Skipping overdue scan because previous scan is still running');
    return;
  }
  isRunning = true;
  try {
    await runOverdueScan();
  } catch (err) {
    logger.error('Scheduled overdue scan failed', { error: err.message });
  } finally {
    isRunning = false;
  }
}

function startOverdueJob() {
  if (!config.overdueJob.enabled) {
    logger.info('Overdue background job is disabled by configuration');
    return;
  }
  if (timer) return;

  // Run an initial scan shortly after boot, then repeat on interval
  setTimeout(executeSafely, 5000).unref();

  timer = setInterval(executeSafely, config.overdueJob.intervalMs);
  timer.unref();

  logger.info('Overdue background job scheduled', {
    intervalMinutes: config.overdueJob.intervalMs / 60000,
  });
}

function stopOverdueJob() {
  if (timer) {
    clearInterval(timer);
    timer = null;
    logger.info('Overdue background job stopped');
  }
}

module.exports = {
  startOverdueJob,
  stopOverdueJob,
};

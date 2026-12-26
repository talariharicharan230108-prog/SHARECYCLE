'use strict';

const fs = require('fs');
const path = require('path');
const config = require('./env');

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const activeLevel = LEVELS[config.logLevel] ?? LEVELS.info;

const ERROR_LOG_FILE = path.join(config.logsDir, 'error.log');
const AUDIT_LOG_FILE = path.join(config.logsDir, 'audit.log');

if (!config.isTest) {
  fs.mkdirSync(config.logsDir, { recursive: true });
}

const SENSITIVE_KEY_PATTERN = /pass(word)?|token|secret|authorization|cookie|jwt|api[-_]?key|credential/i;

function redactSensitive(value, depth = 0) {
  if (depth > 5 || value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      ...(config.isProduction ? {} : { stack: value.stack }),
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }
  const clean = {};
  for (const [key, val] of Object.entries(value)) {
    clean[key] = SENSITIVE_KEY_PATTERN.test(key) ? '[REDACTED]' : redactSensitive(val, depth + 1);
  }
  return clean;
}

function appendLine(filePath, line) {
  if (config.isTest) return;
  fs.appendFile(filePath, `${line}\n`, 'utf8', (err) => {
    if (err) {
      console.error(`Failed to write log file ${filePath}:`, err.message);
    }
  });
}

function writeLog(level, message, meta) {
  const entry = {
    timestamp: new Date().toISOString(),
    level: level.toUpperCase(),
    message,
    ...(meta !== undefined ? { meta: redactSensitive(meta) } : {}),
  };
  const line = JSON.stringify(entry);

  if (level === 'error') {
    appendLine(ERROR_LOG_FILE, line);
  }

  if (LEVELS[level] > activeLevel) return;

  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

function writeAuditFile(entry) {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    ...redactSensitive(entry),
  });
  appendLine(AUDIT_LOG_FILE, line);
}

module.exports = {
  error: (msg, meta) => writeLog('error', msg, meta),
  warn: (msg, meta) => writeLog('warn', msg, meta),
  info: (msg, meta) => writeLog('info', msg, meta),
  debug: (msg, meta) => writeLog('debug', msg, meta),
  redactSensitive,
  writeAuditFile,
  ERROR_LOG_FILE,
  AUDIT_LOG_FILE,
};

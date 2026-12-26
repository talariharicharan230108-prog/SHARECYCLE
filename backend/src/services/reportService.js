'use strict';

const { pipeline } = require('stream/promises');
const { Transaction } = require('../models');
const { CsvTransformStream } = require('../utils/csvStream');
const { logAudit } = require('./auditService');
const { AUDIT_ACTIONS } = require('../constants');
const logger = require('../config/logger');

const TRANSACTION_CSV_COLUMNS = [
  { label: 'Transaction ID', value: (doc) => doc._id },
  { label: 'Item Title', value: (doc) => doc.item?.title || '' },
  { label: 'Category', value: (doc) => doc.item?.category || '' },
  { label: 'Owner Name', value: (doc) => doc.owner?.fullName || '' },
  { label: 'Owner Email', value: (doc) => doc.owner?.email || '' },
  { label: 'Borrower Name', value: (doc) => doc.borrower?.fullName || '' },
  { label: 'Borrower Email', value: (doc) => doc.borrower?.email || '' },
  { label: 'Status', value: (doc) => doc.status },
  { label: 'Start Date', value: (doc) => doc.startDate },
  { label: 'Expected Return Date', value: (doc) => doc.expectedReturnDate },
  { label: 'Actual Return Date', value: (doc) => doc.actualReturnDate || '' },
  { label: 'Late Return', value: (doc) => (doc.isLateReturn ? 'YES' : 'NO') },
  { label: 'Condition At Handover', value: (doc) => doc.conditionAtHandover || '' },
  { label: 'Condition At Return', value: (doc) => doc.conditionAtReturn || '' },
  { label: 'Created At', value: (doc) => doc.createdAt },
];

/**
 * Real O(1)-memory Node.js Stream pipeline:
 * MongoDB cursor -> CsvTransformStream -> HTTP response (res)
 */
async function streamTransactionsCsv(req, res, filter = {}, filename = 'sharecycle-transactions.csv') {
  const controller = new AbortController();
  req.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const cursor = Transaction.find(filter)
    .populate('item', 'title category')
    .populate('owner', 'fullName email')
    .populate('borrower', 'fullName email')
    .sort({ createdAt: -1 })
    .lean()
    .cursor();

  const csvTransform = new CsvTransformStream(TRANSACTION_CSV_COLUMNS);

  await logAudit({
    action: AUDIT_ACTIONS.REPORT_EXPORTED,
    resourceType: 'REPORT',
    metadata: { format: 'CSV', filename },
    req,
  });

  try {
    await pipeline(cursor, csvTransform, res, { signal: controller.signal });
  } catch (err) {
    if (err.name === 'AbortError') {
      logger.warn('Client aborted CSV stream download', { requestId: req.requestId, filename });
      return;
    }
    throw err;
  }
}

module.exports = {
  TRANSACTION_CSV_COLUMNS,
  streamTransactionsCsv,
};

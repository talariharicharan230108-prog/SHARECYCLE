'use strict';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfDayUTC(date) {
  const d = parseDate(date);
  if (!d) return null;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
}

function endOfDayUTC(date) {
  const d = parseDate(date);
  if (!d) return null;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
}

function diffInDays(start, end) {
  const s = parseDate(start);
  const e = parseDate(end);
  if (!s || !e) return 0;
  return Math.ceil((e.getTime() - s.getTime()) / MS_PER_DAY);
}

/**
 * Checks whether two closed/half-open date intervals overlap: [aStart, aEnd] vs [bStart, bEnd]
 */
function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart <= bEnd && bStart <= aEnd;
}

module.exports = {
  MS_PER_DAY,
  parseDate,
  startOfDayUTC,
  endOfDayUTC,
  diffInDays,
  rangesOverlap,
};

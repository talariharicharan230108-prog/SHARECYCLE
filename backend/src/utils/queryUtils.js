'use strict';

/**
 * Escapes special regex characters to prevent ReDoS and regex injection
 * when constructing MongoDB $regex searches from user input.
 */
function escapeRegex(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Parses and clamps pagination parameters.
 */
function parsePagination(query = {}, defaults = { page: 1, limit: 12, maxLimit: 100 }) {
  const rawPage = Number.parseInt(query.page, 10);
  const rawLimit = Number.parseInt(query.limit, 10);
  const page = Number.isNaN(rawPage) || rawPage < 1 ? defaults.page : rawPage;
  const limit = Number.isNaN(rawLimit) || rawLimit < 1
    ? defaults.limit
    : Math.min(rawLimit, defaults.maxLimit);
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

/**
 * Maps a requested sort key against an explicit allowlist.
 * Prevents arbitrary field sorting attacks.
 */
function parseSort(sortInput, allowedMap, defaultSort = { createdAt: -1 }) {
  if (!sortInput || typeof sortInput !== 'string') return defaultSort;
  const key = sortInput.trim();
  return Object.prototype.hasOwnProperty.call(allowedMap, key)
    ? allowedMap[key]
    : defaultSort;
}

function buildPaginationMeta(total, page, limit) {
  const totalPages = Math.max(Math.ceil(total / limit), 1);
  return {
    total,
    page,
    limit,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}

module.exports = {
  escapeRegex,
  parsePagination,
  parseSort,
  buildPaginationMeta,
};

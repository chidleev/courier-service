'use strict';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/** Разбирает limit/offset из query-параметров и возвращает безопасные значения. */
function parsePagination(query = {}) {
  const rawLimit = Number.parseInt(query.limit, 10);
  const rawOffset = Number.parseInt(query.offset, 10);

  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), MAX_LIMIT) : DEFAULT_LIMIT;
  const offset = Number.isFinite(rawOffset) && rawOffset > 0 ? rawOffset : 0;

  return { limit, offset };
}

function buildPage(items, total, { limit, offset }) {
  return {
    items,
    total,
    limit,
    offset,
    hasMore: offset + items.length < total,
  };
}

module.exports = { parsePagination, buildPage };

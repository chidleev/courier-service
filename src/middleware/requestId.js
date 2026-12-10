'use strict';

const { randomUUID } = require('crypto');

/**
 * Добавляет идентификатор запроса: используется в логах и ответах об ошибках.
 * Если клиент прислал X-Request-Id, он сохраняется для сквозной трассировки.
 */
function requestId(req, res, next) {
  req.id = req.headers['x-request-id'] || randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
}

module.exports = requestId;

'use strict';

const { NotFoundError } = require('../domain/errors');

/** Обработчик неизвестных маршрутов. */
function notFound(req, res, next) {
  next(new NotFoundError(`Маршрут ${req.method} ${req.originalUrl} не найден`));
}

module.exports = notFound;

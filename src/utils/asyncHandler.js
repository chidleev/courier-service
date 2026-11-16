'use strict';

/** Обёртка для async-контроллеров: пробрасывает ошибки в errorHandler. */
module.exports = function asyncHandler(handler) {
  return function wrapped(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
};

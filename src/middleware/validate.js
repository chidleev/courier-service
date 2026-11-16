'use strict';

const { ValidationError } = require('../domain/errors');

/**
 * Валидация запроса по Joi-схеме.
 * По умолчанию проверяется body, можно указать params или query.
 */
function validate(schema, source = 'body') {
  return function validateMiddleware(req, res, next) {
    const { value, error } = schema.validate(req[source], {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });

    if (error) {
      const details = error.details.map((item) => ({
        field: item.path.join('.'),
        message: item.message,
      }));
      return next(new ValidationError('Некорректные входные данные', details));
    }

    req[source] = value;
    return next();
  };
}

module.exports = validate;

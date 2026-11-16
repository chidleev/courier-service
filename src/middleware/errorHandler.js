'use strict';

const config = require('../config');
const logger = require('../utils/logger');
const { AppError, ValidationError } = require('../domain/errors');

/** Единый формат ошибок API. */
// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
        requestId: req.id,
      },
    });
  }

  if (error.name === 'SequelizeValidationError') {
    const details = error.errors.map((item) => ({
      field: item.path,
      message: item.message,
    }));
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Некорректные данные',
        details,
        requestId: req.id,
      },
    });
  }

  if (error.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({
      error: {
        code: 'UNIQUE_CONSTRAINT_VIOLATION',
        message: 'Запись с такими данными уже существует',
        requestId: req.id,
      },
    });
  }

  if (error instanceof ValidationError) {
    return res.status(400).json({
      error: { code: error.code, message: error.message, requestId: req.id },
    });
  }

  logger.error('Необработанная ошибка', {
    requestId: req.id,
    method: req.method,
    path: req.originalUrl,
    message: error.message,
    stack: config.isProduction ? undefined : error.stack,
  });

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Внутренняя ошибка сервера',
      requestId: req.id,
    },
  });
}

module.exports = errorHandler;

'use strict';

/**
 * Прикладные ошибки. Код ошибки – машиночитаемая строка, которая
 * возвращается клиенту в поле error.code.
 */
class AppError extends Error {
  constructor(statusCode, code, message, details = undefined) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

class ValidationError extends AppError {
  constructor(message = 'Некорректные входные данные', details) {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Требуется авторизация') {
    super(401, 'UNAUTHORIZED', message);
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'Действие запрещено для текущего пользователя') {
    super(403, 'FORBIDDEN', message);
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Ресурс не найден') {
    super(404, 'NOT_FOUND', message);
  }
}

class ConflictError extends AppError {
  constructor(code = 'CONFLICT', message = 'Операция конфликтует с текущим состоянием ресурса') {
    super(409, code, message);
  }
}

class UpstreamError extends AppError {
  constructor(code = 'UPSTREAM_UNAVAILABLE', message = 'Внешний сервис недоступен') {
    super(502, code, message);
  }
}

module.exports = {
  AppError,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  UpstreamError,
};

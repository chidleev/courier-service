'use strict';

const jwt = require('jsonwebtoken');
const { timingSafeEqual } = require('crypto');

const config = require('../config');
const { UnauthorizedError, ForbiddenError } = require('../domain/errors');

function extractBearerToken(header) {
  if (!header || typeof header !== 'string') return null;
  const [scheme, token] = header.split(' ');
  if (!token || scheme.toLowerCase() !== 'bearer') return null;
  return token;
}

/** Проверяет JWT курьера и помещает данные в req.auth. */
function authenticate(req, res, next) {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    return next(new UnauthorizedError('Не передан заголовок Authorization: Bearer <token>'));
  }

  try {
    const payload = jwt.verify(token, config.auth.jwtSecret, { issuer: 'courier-service' });
    if (payload.role !== 'courier') {
      return next(new ForbiddenError('Токен не принадлежит курьеру'));
    }
    req.auth = {
      courierId: payload.sub,
      role: payload.role,
      name: payload.name,
    };
    return next();
  } catch (error) {
    const message =
      error.name === 'TokenExpiredError'
        ? 'Срок действия токена истёк'
        : 'Некорректный токен авторизации';
    return next(new UnauthorizedError(message));
  }
}

/** Сравнение строк без утечки длины по времени выполнения. */
function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Проверяет межсервисный токен Order Service (заголовок X-Service-Token). */
function requireServiceToken(req, res, next) {
  const token = req.headers['x-service-token'];
  if (!token) {
    return next(new UnauthorizedError('Не передан заголовок X-Service-Token'));
  }
  if (!safeEqual(token, config.auth.serviceToken)) {
    return next(new ForbiddenError('Неверный межсервисный токен'));
  }
  return next();
}

module.exports = {
  authenticate,
  requireServiceToken,
  extractBearerToken,
};

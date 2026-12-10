'use strict';

/**
 * Joi-схемы для маршрутов курьера и доставок. Валидация выполняется
 * middleware validate() до контроллера; неизвестные поля отбрасываются,
 * а сообщения об ошибках сразу на русском языке.
 */
const Joi = require('joi');

/** Телефон: 10–15 цифр, необязательный префикс +. */
const phone = Joi.string()
  .pattern(/^\+?[0-9]{10,15}$/)
  .required()
  .messages({
    'string.pattern.base': 'Телефон должен содержать 10–15 цифр и может начинаться с +',
    'any.required': 'Телефон обязателен',
  });

/** POST /auth/register: имя, телефон и пароль нового курьера. */
const registerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).required().messages({
    'string.min': 'Имя должно содержать не менее 2 символов',
    'string.max': 'Имя должно содержать не более 120 символов',
    'any.required': 'Имя обязательно',
  }),
  phone,
  password: Joi.string().min(8).max(72).required().messages({
    'string.min': 'Пароль должен содержать не менее 8 символов',
    'string.max': 'Пароль должен содержать не более 72 символов',
    'any.required': 'Пароль обязателен',
  }),
});

/** POST /auth/login: телефон и пароль существующего курьера. */
const loginSchema = Joi.object({
  phone,
  password: Joi.string().required().messages({ 'any.required': 'Пароль обязателен' }),
});

/** PATCH /couriers/me/status: вручную можно выставить только AVAILABLE или OFFLINE. */
const statusSchema = Joi.object({
  status: Joi.string()
    .valid('AVAILABLE', 'OFFLINE')
    .required()
    .messages({
      'any.only': 'Допустимые значения статуса: AVAILABLE или OFFLINE',
      'any.required': 'Статус обязателен',
    }),
});

/** PUT /couriers/me/location: широта [-90; 90] и долгота [-180; 180]. */
const locationSchema = Joi.object({
  latitude: Joi.number().min(-90).max(90).required().messages({
    'number.base': 'Широта должна быть числом',
    'number.min': 'Широта должна быть в диапазоне от -90 до 90',
    'number.max': 'Широта должна быть в диапазоне от -90 до 90',
    'any.required': 'Широта обязательна',
  }),
  longitude: Joi.number().min(-180).max(180).required().messages({
    'number.base': 'Долгота должна быть числом',
    'number.min': 'Долгота должна быть в диапазоне от -180 до 180',
    'number.max': 'Долгота должна быть в диапазоне от -180 до 180',
    'any.required': 'Долгота обязательна',
  }),
});

/** path-параметр id: все идентификаторы в API – UUID v4. */
const idParamSchema = Joi.object({
  id: Joi.string().uuid({ version: 'uuidv4' }).required().messages({
    'string.guid': 'Идентификатор должен быть UUID v4',
    'string.uuid': 'Идентификатор должен быть UUID v4',
    'any.required': 'Идентификатор обязателен',
  }),
});

/** query-параметры списков: пагинация и фильтр по статусу доставки. */
const listQuerySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(100).optional(),
  offset: Joi.number().integer().min(0).optional(),
  status: Joi.string()
    .valid(
      'SEARCHING_COURIER',
      'COURIER_ASSIGNED',
      'PICKED_UP',
      'DELIVERING',
      'COMPLETED',
      'CANCELLED'
    )
    .optional(),
});

/** POST /deliveries/:id/cancel: причина отмены обязательна (3–255 символов). */
const cancelSchema = Joi.object({
  reason: Joi.string().trim().min(3).max(255).required().messages({
    'string.min': 'Причина отмены должна содержать не менее 3 символов',
    'string.max': 'Причина отмены должна содержать не более 255 символов',
    'any.required': 'Причина отмены обязательна',
  }),
});

module.exports = {
  registerSchema,
  loginSchema,
  statusSchema,
  locationSchema,
  idParamSchema,
  listQuerySchema,
  cancelSchema,
};

'use strict';

const Joi = require('joi');

const phone = Joi.string()
  .pattern(/^\+?[0-9]{10,15}$/)
  .required()
  .messages({
    'string.pattern.base': 'Телефон должен содержать 10–15 цифр и может начинаться с +',
    'any.required': 'Телефон обязателен',
  });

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

const loginSchema = Joi.object({
  phone,
  password: Joi.string().required().messages({ 'any.required': 'Пароль обязателен' }),
});

const statusSchema = Joi.object({
  status: Joi.string()
    .valid('AVAILABLE', 'OFFLINE')
    .required()
    .messages({
      'any.only': 'Допустимые значения статуса: AVAILABLE или OFFLINE',
      'any.required': 'Статус обязателен',
    }),
});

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

const idParamSchema = Joi.object({
  id: Joi.string().uuid({ version: 'uuidv4' }).required().messages({
    'string.guid': 'Идентификатор должен быть UUID v4',
    'string.uuid': 'Идентификатор должен быть UUID v4',
    'any.required': 'Идентификатор обязателен',
  }),
});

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

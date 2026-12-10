'use strict';

/**
 * Joi-схемы входящих событий Order Service. Событие имеет единый конверт
 * { eventId, eventType, occurredAt, payload }; для каждого маршрута
 * eventType фиксирован, а payload проверяется отдельно.
 */
const Joi = require('joi');

/** Обязательный UUID v4 с понятным сообщением об ошибке. */
const uuid = (label) =>
  Joi.string().uuid({ version: 'uuidv4' }).required().messages({
    'string.guid': `${label} должен быть UUID v4`,
    'string.uuid': `${label} должен быть UUID v4`,
    'string.empty': `${label} обязателен`,
    'any.required': `${label} обязателен`,
  });

/** Широта/долгота в допустимом диапазоне. */
const coordinate = (label, limit, unit) =>
  Joi.number().min(-limit).max(limit).required().messages({
    'number.base': `${label} должна быть числом`,
    'number.min': `${label} должна быть в диапазоне от -${limit} до ${limit} (${unit})`,
    'number.max': `${label} должна быть в диапазоне от -${limit} до ${limit} (${unit})`,
    'any.required': `${label} обязательна`,
  });

/** Адрес ресторана или клиента: 3–255 символов. */
const address = (label) =>
  Joi.string().trim().min(3).max(255).required().messages({
    'string.empty': `${label} обязателен`,
    'string.min': `${label} должен содержать не менее 3 символов`,
    'string.max': `${label} должен содержать не более 255 символов`,
    'any.required': `${label} обязателен`,
  });

/** Общий конверт события, который дополняется схемой конкретного маршрута. */
const eventEnvelope = Joi.object({
  eventId: uuid('eventId'),
  eventType: Joi.string().required().messages({
    'any.required': 'eventType обязателен',
  }),
  occurredAt: Joi.string().isoDate().required().messages({
    'string.isoDate': 'occurredAt должен быть датой в формате ISO 8601',
    'string.empty': 'occurredAt обязателен',
    'any.required': 'occurredAt обязателен',
  }),
  payload: Joi.object().required().messages({
    'any.required': 'payload обязателен',
    'object.base': 'payload должен быть объектом',
  }),
});

/** OrderReady: адреса и координаты ресторана и клиента обязательны. */
const orderReadySchema = eventEnvelope.keys({
  eventType: Joi.string().valid('OrderReady').required().messages({
    'any.only': 'Для этого маршрута eventType должен быть OrderReady',
    'any.required': 'eventType обязателен',
  }),
  payload: Joi.object({
    orderId: uuid('payload.orderId'),
    pickupAddress: address('payload.pickupAddress'),
    pickupLatitude: coordinate('payload.pickupLatitude', 90, 'широта'),
    pickupLongitude: coordinate('payload.pickupLongitude', 180, 'долгота'),
    deliveryAddress: address('payload.deliveryAddress'),
    deliveryLatitude: coordinate('payload.deliveryLatitude', 90, 'широта'),
    deliveryLongitude: coordinate('payload.deliveryLongitude', 180, 'долгота'),
  })
    .unknown(true)
    .required(),
});

/** OrderCancelled: обязателен orderId, причина и время отмены необязательны. */
const orderCancelledSchema = eventEnvelope.keys({
  eventType: Joi.string().valid('OrderCancelled').required().messages({
    'any.only': 'Для этого маршрута eventType должен быть OrderCancelled',
    'any.required': 'eventType обязателен',
  }),
  payload: Joi.object({
    orderId: uuid('payload.orderId'),
    reason: Joi.string().trim().max(255).optional().messages({
      'string.max': 'Причина отмены должна содержать не более 255 символов',
    }),
    cancelledAt: Joi.string().isoDate().optional().messages({
      'string.isoDate': 'cancelledAt должен быть датой в формате ISO 8601',
    }),
  })
    .unknown(true)
    .required(),
});

module.exports = {
  orderReadySchema,
  orderCancelledSchema,
};

'use strict';

/**
 * Joi-схемы служебных маршрутов /service/* (мониторинг и отладка).
 * Доступ к ним защищён межсервисным токеном, а не JWT курьера.
 */
const Joi = require('joi');

/** query-параметры журнала outbox_events. */
const outboxQuerySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(100).optional(),
  offset: Joi.number().integer().min(0).optional(),
  status: Joi.string().valid('PENDING', 'SENT', 'FAILED').optional(),
});

/** query-параметры служебного списка всех доставок. */
const deliveryQuerySchema = Joi.object({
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

module.exports = { outboxQuerySchema, deliveryQuerySchema };

'use strict';

const Joi = require('joi');

const outboxQuerySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(100).optional(),
  offset: Joi.number().integer().min(0).optional(),
  status: Joi.string().valid('PENDING', 'SENT', 'FAILED').optional(),
});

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

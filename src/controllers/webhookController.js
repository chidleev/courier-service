'use strict';

const webhookService = require('../services/webhookService');
const asyncHandler = require('../utils/asyncHandler');

const webhookController = {
  orderReady: asyncHandler(async (req, res) => {
    const { delivery, created, duplicate } = await webhookService.handleOrderReady(req.body);

    res.status(200).json({
      orderId: req.body.payload.orderId,
      deliveryId: delivery ? delivery.id : null,
      status: delivery ? delivery.status : null,
      created,
      duplicate,
    });
  }),

  orderCancelled: asyncHandler(async (req, res) => {
    const { delivery, cancelled, duplicate } = await webhookService.handleOrderCancelled(req.body);

    res.status(200).json({
      orderId: req.body.payload.orderId,
      deliveryId: delivery ? delivery.id : null,
      status: delivery ? delivery.status : 'DELIVERY_NOT_FOUND',
      cancelled,
      duplicate,
    });
  }),
};

module.exports = webhookController;

'use strict';

/**
 * HTTP-слой входящих webhook Order Service.
 * Тело уже провалидировано Joi-схемой, защита X-Service-Token выполнена
 * в маршруте. Контроллер возвращает краткий результат обработки события.
 */
const webhookService = require('../services/webhookService');
const asyncHandler = require('../utils/asyncHandler');

const webhookController = {
  /** POST /webhooks/order-ready – создать доставку по готовому заказу. */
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

  /** POST /webhooks/order-cancelled – отменить доставку по команде Order Service. */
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

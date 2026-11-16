'use strict';

const express = require('express');

const webhookController = require('../controllers/webhookController');
const { requireServiceToken } = require('../middleware/authenticate');
const validate = require('../middleware/validate');
const { orderReadySchema, orderCancelledSchema } = require('../validators/webhookValidators');

const router = express.Router();

router.use(requireServiceToken);

/**
 * @openapi
 * /api/v1/webhooks/order-ready:
 *   post:
 *     tags: [Webhook]
 *     summary: Событие OrderReady от Order Service
 *     description: Создаёт доставку для готового заказа, рассчитывает маршрут и запускает подбор курьера. Повторный eventId или orderId не создаёт вторую доставку.
 *     security: [{ serviceToken: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/OrderReadyEvent' }
 *     responses:
 *       200:
 *         description: Событие обработано (в том числе повторно)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/WebhookResult' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.post('/order-ready', validate(orderReadySchema), webhookController.orderReady);

/**
 * @openapi
 * /api/v1/webhooks/order-cancelled:
 *   post:
 *     tags: [Webhook]
 *     summary: Событие OrderCancelled от Order Service
 *     description: Отменяет доставку, если она создана, и освобождает курьера. Обратное событие DeliveryCancelled не отправляется, чтобы не дублировать команду.
 *     security: [{ serviceToken: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/OrderCancelledEvent' }
 *     responses:
 *       200:
 *         description: Событие обработано
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/WebhookResult' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.post('/order-cancelled', validate(orderCancelledSchema), webhookController.orderCancelled);

module.exports = router;

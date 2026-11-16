'use strict';

const express = require('express');

const serviceController = require('../controllers/serviceController');
const { requireServiceToken } = require('../middleware/authenticate');
const validate = require('../middleware/validate');
const { outboxQuerySchema, deliveryQuerySchema } = require('../validators/serviceValidators');

const router = express.Router();

router.use(requireServiceToken);

/**
 * @openapi
 * /api/v1/service/deliveries:
 *   get:
 *     tags: [Service]
 *     summary: Служебный список доставок
 *     description: Возвращает доставки в любом состоянии. Используется для мониторинга и отладки интеграции.
 *     security: [{ serviceToken: [] }]
 *     parameters:
 *       - { in: query, name: limit, schema: { type: integer, default: 20 } }
 *       - { in: query, name: offset, schema: { type: integer, default: 0 } }
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [SEARCHING_COURIER, COURIER_ASSIGNED, PICKED_UP, DELIVERING, COMPLETED, CANCELLED]
 *     responses:
 *       200:
 *         description: Список доставок
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Page' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.get('/deliveries', validate(deliveryQuerySchema, 'query'), serviceController.listDeliveries);

/**
 * @openapi
 * /api/v1/service/outbox:
 *   get:
 *     tags: [Service]
 *     summary: Журнал исходящих событий
 *     description: Показывает события outbox_events, их статус, число попыток и текст последней ошибки.
 *     security: [{ serviceToken: [] }]
 *     parameters:
 *       - { in: query, name: limit, schema: { type: integer, default: 20 } }
 *       - { in: query, name: offset, schema: { type: integer, default: 0 } }
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [PENDING, SENT, FAILED] }
 *     responses:
 *       200:
 *         description: Записи журнала
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/Page'
 *                 - type: object
 *                   properties:
 *                     items:
 *                       type: array
 *                       items: { $ref: '#/components/schemas/OutboxEvent' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.get('/outbox', validate(outboxQuerySchema, 'query'), serviceController.listOutbox);

/**
 * @openapi
 * /api/v1/service/couriers/stats:
 *   get:
 *     tags: [Service]
 *     summary: Количество курьеров по статусам
 *     security: [{ serviceToken: [] }]
 *     responses:
 *       200:
 *         description: Статистика
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 byStatus:
 *                   type: object
 *                   properties:
 *                     OFFLINE: { type: integer, example: 1 }
 *                     AVAILABLE: { type: integer, example: 3 }
 *                     BUSY: { type: integer, example: 0 }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.get('/couriers/stats', serviceController.courierStats);

module.exports = router;

'use strict';

const express = require('express');

const deliveryController = require('../controllers/deliveryController');
const { authenticate } = require('../middleware/authenticate');
const validate = require('../middleware/validate');
const {
  idParamSchema,
  listQuerySchema,
  cancelSchema,
} = require('../validators/courierValidators');

const router = express.Router();

router.use(authenticate);

const idParam = validate(idParamSchema, 'params');

/**
 * @openapi
 * /api/v1/deliveries/available:
 *   get:
 *     tags: [Delivery]
 *     summary: Доставки, ожидающие курьера
 *     description: Возвращает доставки в состоянии SEARCHING_COURIER. Курьер видит адреса, расстояние и время в пути.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 100, default: 20 } }
 *       - { in: query, name: offset, schema: { type: integer, minimum: 0, default: 0 } }
 *     responses:
 *       200:
 *         description: Список доступных доставок
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/Page'
 *                 - type: object
 *                   properties:
 *                     items:
 *                       type: array
 *                       items: { $ref: '#/components/schemas/Delivery' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/available', validate(listQuerySchema, 'query'), deliveryController.listAvailable);

/**
 * @openapi
 * /api/v1/deliveries/current:
 *   get:
 *     tags: [Delivery]
 *     summary: Текущая доставка курьера
 *     description: Возвращает активную доставку (назначена, получена или доставляется) либо 204, если активной доставки нет.
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Активная доставка
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Delivery' }
 *       204: { description: Активной доставки нет }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/current', deliveryController.current);

/**
 * @openapi
 * /api/v1/deliveries:
 *   get:
 *     tags: [Delivery]
 *     summary: История доставок курьера
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 100, default: 20 } }
 *       - { in: query, name: offset, schema: { type: integer, minimum: 0, default: 0 } }
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [COURIER_ASSIGNED, PICKED_UP, DELIVERING, COMPLETED, CANCELLED]
 *     responses:
 *       200:
 *         description: Список доставок курьера
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/Page'
 *                 - type: object
 *                   properties:
 *                     items:
 *                       type: array
 *                       items: { $ref: '#/components/schemas/Delivery' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/', validate(listQuerySchema, 'query'), deliveryController.listMine);

/**
 * @openapi
 * /api/v1/deliveries/{id}:
 *   get:
 *     tags: [Delivery]
 *     summary: Просмотр доставки
 *     description: Курьер получает доступ к доступным доставкам и к доставкам, назначенным ему.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200:
 *         description: Доставка
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Delivery' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get('/:id', idParam, deliveryController.getById);

/**
 * @openapi
 * /api/v1/deliveries/{id}/accept:
 *   post:
 *     tags: [Delivery]
 *     summary: Принятие назначенной доставки
 *     description: Подтверждает готовность выполнить доставку. Статус доставки не меняется, фиксируется время принятия.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200:
 *         description: Доставка принята
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Delivery' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       409: { $ref: '#/components/responses/Conflict' }
 */
router.post('/:id/accept', idParam, deliveryController.accept);

/**
 * @openapi
 * /api/v1/deliveries/{id}/pickup:
 *   post:
 *     tags: [Delivery]
 *     summary: Подтверждение получения заказа в ресторане
 *     description: Переводит доставку из COURIER_ASSIGNED в PICKED_UP и ставит событие DeliveryPickedUp в outbox.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200:
 *         description: Заказ получен
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Delivery' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       409: { $ref: '#/components/responses/Conflict' }
 */
router.post('/:id/pickup', idParam, deliveryController.pickup);

/**
 * @openapi
 * /api/v1/deliveries/{id}/start:
 *   post:
 *     tags: [Delivery]
 *     summary: Начало доставки
 *     description: Переводит доставку из PICKED_UP в DELIVERING. Пропустить этап получения заказа нельзя.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200:
 *         description: Доставка начата
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Delivery' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       409: { $ref: '#/components/responses/Conflict' }
 */
router.post('/:id/start', idParam, deliveryController.start);

/**
 * @openapi
 * /api/v1/deliveries/{id}/complete:
 *   post:
 *     tags: [Delivery]
 *     summary: Завершение доставки
 *     description: Переводит доставку в COMPLETED, освобождает курьера и создаёт событие DeliveryCompleted.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200:
 *         description: Доставка завершена
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Delivery' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       409: { $ref: '#/components/responses/Conflict' }
 */
router.post('/:id/complete', idParam, deliveryController.complete);

/**
 * @openapi
 * /api/v1/deliveries/{id}/cancel:
 *   post:
 *     tags: [Delivery]
 *     summary: Отмена доставки курьером
 *     description: Отменяет назначенную доставку, сохраняет причину, освобождает курьера и создаёт событие DeliveryCancelled.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [reason]
 *             properties:
 *               reason: { type: string, minLength: 3, maxLength: 255, example: 'Поломка транспорта' }
 *     responses:
 *       200:
 *         description: Доставка отменена
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Delivery' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       409: { $ref: '#/components/responses/Conflict' }
 */
router.post('/:id/cancel', idParam, validate(cancelSchema), deliveryController.cancel);

module.exports = router;

'use strict';

const express = require('express');

const courierController = require('../controllers/courierController');
const { authenticate } = require('../middleware/authenticate');
const validate = require('../middleware/validate');
const { statusSchema, locationSchema } = require('../validators/courierValidators');

const router = express.Router();

router.use(authenticate);

/**
 * @openapi
 * /api/v1/couriers/me:
 *   get:
 *     tags: [Courier]
 *     summary: Профиль текущего курьера
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Данные курьера
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Courier' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/me', courierController.me);

/**
 * @openapi
 * /api/v1/couriers/me/status:
 *   patch:
 *     tags: [Courier]
 *     summary: Смена рабочего статуса
 *     description: Курьер выходит на смену (AVAILABLE) или завершает работу (OFFLINE). Статус BUSY выставляется автоматически при назначении доставки.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status: { type: string, enum: [AVAILABLE, OFFLINE], example: AVAILABLE }
 *     responses:
 *       200:
 *         description: Статус изменён
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Courier' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       409:
 *         description: Недопустимый переход статуса или курьер занят доставкой
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.patch('/me/status', validate(statusSchema), courierController.changeStatus);

/**
 * @openapi
 * /api/v1/couriers/me/location:
 *   put:
 *     tags: [Courier]
 *     summary: Обновление местоположения
 *     description: Сохраняет последние координаты курьера и время обновления. Координаты используются при подборе ближайшего курьера.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [latitude, longitude]
 *             properties:
 *               latitude: { type: number, minimum: -90, maximum: 90, example: 47.215 }
 *               longitude: { type: number, minimum: -180, maximum: 180, example: 38.925 }
 *     responses:
 *       200:
 *         description: Координаты сохранены
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Courier' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.put('/me/location', validate(locationSchema), courierController.updateLocation);

module.exports = router;

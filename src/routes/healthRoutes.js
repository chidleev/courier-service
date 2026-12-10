'use strict';

const express = require('express');

const serviceController = require('../controllers/serviceController');

const router = express.Router();

/**
 * @openapi
 * /health:
 *   get:
 *     tags: [Health]
 *     summary: Проверка работоспособности сервиса
 *     description: Проверяет доступность приложения и подключения к базе данных.
 *     responses:
 *       200:
 *         description: Сервис работает
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: string, example: ok }
 *                 service: { type: string, example: courier-service }
 *                 version: { type: string, example: 1.0.0 }
 *                 database: { type: string, example: up }
 *                 uptimeSeconds: { type: integer, example: 42 }
 *       503:
 *         description: База данных недоступна
 */
router.get('/', serviceController.health);

/**
 * @openapi
 * /health/order:
 *   get:
 *     tags: [Health]
 *     summary: Проверка доступности Order Service
 *     description: Серверная проверка /health партнёрского Order Service без CORS-ограничений браузера.
 *     responses:
 *       200:
 *           description: Order Service доступен
 *       503:
 *           description: Order Service недоступен
 */
router.get('/order', serviceController.orderHealth);

module.exports = router;

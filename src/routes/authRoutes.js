'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');

const config = require('../config');
const authController = require('../controllers/authController');
const validate = require('../middleware/validate');
const { registerSchema, loginSchema } = require('../validators/courierValidators');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.authMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Слишком много попыток входа. Повторите запрос позже',
    },
  },
});

/**
 * @openapi
 * /api/v1/auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Регистрация курьера
 *     description: Создаёт учётную запись курьера со статусом OFFLINE и возвращает JWT.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, phone, password]
 *             properties:
 *               name: { type: string, example: 'Иван Петров' }
 *               phone: { type: string, example: '+79001000001' }
 *               password: { type: string, format: password, example: 'Courier123!' }
 *     responses:
 *       201:
 *         description: Курьер зарегистрирован
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/AuthResponse' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       409:
 *         description: Телефон уже занят
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post('/register', authLimiter, validate(registerSchema), authController.register);

/**
 * @openapi
 * /api/v1/auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Вход курьера
 *     description: Проверяет телефон и пароль и возвращает JWT для работы с API.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [phone, password]
 *             properties:
 *               phone: { type: string, example: '+79001000001' }
 *               password: { type: string, format: password, example: 'Courier123!' }
 *     responses:
 *       200:
 *         description: Успешный вход
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/AuthResponse' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.post('/login', authLimiter, validate(loginSchema), authController.login);

module.exports = router;

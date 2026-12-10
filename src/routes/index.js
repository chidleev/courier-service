'use strict';

/**
 * Корневой роутер API с префиксом /api/v1 (подключается в src/app.js).
 * Группы: auth (JWT), couriers (JWT), deliveries (JWT), webhooks и service
 * (межсервисный токен X-Service-Token).
 */
const express = require('express');

const authRoutes = require('./authRoutes');
const courierRoutes = require('./courierRoutes');
const deliveryRoutes = require('./deliveryRoutes');
const webhookRoutes = require('./webhookRoutes');
const serviceRoutes = require('./serviceRoutes');

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/couriers', courierRoutes);
router.use('/deliveries', deliveryRoutes);
router.use('/webhooks', webhookRoutes);
router.use('/service', serviceRoutes);

module.exports = router;

'use strict';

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

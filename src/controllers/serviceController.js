'use strict';

/**
 * Служебные HTTP-методы: health-check, мониторинг доставок, журнал outbox,
 * статистика курьеров и проверка доступности Order Service.
 * Все маршруты, кроме /health, защищены заголовком X-Service-Token.
 */
const { sequelize } = require('../db/models');
const packageJson = require('../../package.json');
const deliveryRepository = require('../repositories/deliveryRepository');
const outboxRepository = require('../repositories/outboxRepository');
const courierRepository = require('../repositories/courierRepository');
const orderServiceClient = require('../integrations/orderServiceClient');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, buildPage } = require('../utils/pagination');

const serviceController = {
  health: asyncHandler(async (req, res) => {
    let database = 'up';
    try {
      await sequelize.authenticate();
    } catch (error) {
      database = 'down';
    }

    const status = database === 'up' ? 'ok' : 'degraded';

    res.status(status === 'ok' ? 200 : 503).json({
      status,
      service: 'courier-service',
      version: packageJson.version,
      environment: process.env.NODE_ENV || 'development',
      database,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  }),

  listDeliveries: asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await deliveryRepository.listAll({
      ...pagination,
      status: req.query.status,
    });
    res.json(buildPage(result.items.map((item) => item.toJSON()), result.total, pagination));
  }),

  listOutbox: asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await outboxRepository.list({
      ...pagination,
      status: req.query.status,
    });
    res.json(buildPage(result.items, result.total, pagination));
  }),

  courierStats: asyncHandler(async (req, res) => {
    const byStatus = await courierRepository.countByStatus();
    res.json({ byStatus });
  }),

  orderHealth: asyncHandler(async (req, res) => {
    const result = await orderServiceClient.checkHealth();
    res.status(result.up ? 200 : 503).json({
      status: result.up ? 'ok' : 'degraded',
      orderService: result.up ? 'up' : 'down',
      checkedAt: new Date().toISOString(),
      ...(result.error ? { error: result.error } : {}),
    });
  }),
};

module.exports = serviceController;

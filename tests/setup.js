'use strict';

/**
 * Общая настройка Jest: тестовая БД SQLite :memory:, фиксированные секреты,
 * отключённый планировщик и mock-режим карт. Миграции применяются один раз
 * перед всеми тестами, таблицы очищаются перед каждым тестом.
 */
process.env.NODE_ENV = 'test';
process.env.DATABASE_DIALECT = 'sqlite';
process.env.DATABASE_STORAGE = ':memory:';
process.env.DB_LOGGING = 'false';
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.JWT_EXPIRES_IN = '1h';
process.env.BCRYPT_ROUNDS = '4';
process.env.SERVICE_TOKEN = 'test-service-token';
process.env.SCHEDULER_ENABLED = 'false';
process.env.MAPS_PROVIDER = 'mock';
process.env.ORDER_SERVICE_WEBHOOK_URL = 'http://127.0.0.1:9/api/webhooks/courier';
process.env.LOG_LEVEL = 'error';

const { sequelize } = require('../src/db/models');
const { runMigrations, truncateAll } = require('./helpers/db');

beforeAll(async () => {
  await runMigrations();
});

beforeEach(async () => {
  await truncateAll();
});

afterAll(async () => {
  await sequelize.close();
});

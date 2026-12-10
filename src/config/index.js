'use strict';

/**
 * Единая конфигурация приложения из переменных окружения (.env).
 * Здесь же проверяются обязательные в production секреты: без JWT_SECRET
 * и SERVICE_TOKEN сервис не должен стартовать с dev-значениями.
 */
require('dotenv').config();

const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..', '..');

/** Разбирает булево значение из переменной окружения (1/true/yes/on). */
function bool(value, defaultValue = false) {
  if (value === undefined || value === null || value === '') return defaultValue;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

/** Разбирает целое число; при ошибке возвращает значение по умолчанию. */
function int(value, defaultValue) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : defaultValue;
}

/** Приводит путь SQLite к абсолютному; :memory: оставляет как есть. */
function resolveStorage(value) {
  const target = value && value.trim() ? value.trim() : './data/courier.sqlite';
  if (target === ':memory:') return target;
  return path.isAbsolute(target) ? target : path.join(ROOT_DIR, target);
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

// В production секреты обязательны: приложение не должно стартовать со значениями по умолчанию.
function requiredSecret(name, developmentDefault) {
  const value = process.env[name];
  if (value && value.trim()) return value.trim();
  if (isProduction) {
    throw new Error(`Не задана переменная окружения ${name}: в production значение обязательно`);
  }
  return developmentDefault;
}

const config = {
  env: nodeEnv,
  isProduction,
  isTest,
  rootDir: ROOT_DIR,
  port: int(process.env.PORT, 3000),
  appBaseUrl: process.env.APP_BASE_URL || `http://localhost:${int(process.env.PORT, 3000)}`,
  logLevel: process.env.LOG_LEVEL || (isTest ? 'error' : 'info'),

  database: {
    dialect: (process.env.DATABASE_DIALECT || 'sqlite').toLowerCase(),
    storage: resolveStorage(process.env.DATABASE_STORAGE),
    url: process.env.DATABASE_URL || null,
    logging: bool(process.env.DB_LOGGING, false) && !isTest,
  },

  auth: {
    jwtSecret: requiredSecret('JWT_SECRET', 'dev-only-jwt-secret-change-me'),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
    bcryptRounds: int(process.env.BCRYPT_ROUNDS, isTest ? 4 : 10),
    serviceToken: requiredSecret('SERVICE_TOKEN', 'dev-service-token-change-me'),
  },

  orderService: {
    webhookUrl: process.env.ORDER_SERVICE_WEBHOOK_URL || 'http://localhost:4000/api/webhooks/courier',
    timeoutMs: int(process.env.ORDER_SERVICE_TIMEOUT_MS, 8000),
  },

  outbox: {
    dispatchIntervalMs: int(process.env.OUTBOX_DISPATCH_INTERVAL_MS, 5000),
    maxAttempts: int(process.env.OUTBOX_MAX_ATTEMPTS, 10),
    baseRetryDelayMs: int(process.env.OUTBOX_BASE_RETRY_DELAY_MS, 5000),
    maxRetryDelayMs: int(process.env.OUTBOX_MAX_RETRY_DELAY_MS, 300000),
  },

  scheduler: {
    enabled: bool(process.env.SCHEDULER_ENABLED, !isTest),
    assignmentIntervalMs: int(process.env.ASSIGNMENT_INTERVAL_MS, 10000),
    searchTimeoutCheckIntervalMs: int(process.env.SEARCH_TIMEOUT_CHECK_INTERVAL_MS, 15000),
    searchTimeoutMs: int(process.env.SEARCH_TIMEOUT_MS, 180000),
    assignMaxDistanceMeters: int(process.env.COURIER_ASSIGN_MAX_DISTANCE_M, 15000),
  },

  maps: {
    provider: (process.env.MAPS_PROVIDER || 'mock').toLowerCase(),
    apiKey: process.env.ORS_API_KEY || '',
    baseUrl: process.env.ORS_BASE_URL || 'https://api.openrouteservice.org',
    profile: process.env.ORS_PROFILE || 'driving-car',
    timeoutMs: int(process.env.ORS_TIMEOUT_MS, 8000),
    mockRoadFactor: Number.parseFloat(process.env.MOCK_ROAD_FACTOR || '1.3'),
    mockSpeedKmh: Number.parseFloat(process.env.MOCK_SPEED_KMH || '25'),
  },

  rateLimit: {
    windowMs: int(process.env.RATE_LIMIT_WINDOW_MS, 60000),
    max: int(process.env.RATE_LIMIT_MAX, 120),
    authMax: int(process.env.AUTH_RATE_LIMIT_MAX, 20),
  },
};

if (config.maps.provider === 'ors' && !config.maps.apiKey && isProduction) {
  throw new Error('MAPS_PROVIDER=ors требует ORS_API_KEY');
}

if (isProduction && config.database.dialect === 'sqlite') {
  // Не ошибка: SQLite допустима на Serv00 при одном процессе, но пишем предупреждение.
  // eslint-disable-next-line no-console
  console.warn('[config] production работает на SQLite: для нескольких процессов используйте PostgreSQL');
}

module.exports = config;

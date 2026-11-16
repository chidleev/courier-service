'use strict';

/**
 * Точка входа приложения.
 * Файл называется app.js, потому что Phusion Passenger на Serv00
 * запускает именно его из каталога public_nodejs.
 */
require('dotenv').config();

const app = require('./src/app');
const config = require('./src/config');
const logger = require('./src/utils/logger');
const { sequelize } = require('./src/db/models');
const { startScheduler, stopScheduler } = require('./src/jobs/scheduler');

let server;

async function bootstrap() {
  try {
    await sequelize.authenticate();
    logger.info('Подключение к базе данных установлено', {
      dialect: config.database.dialect,
    });
  } catch (error) {
    logger.error('Не удалось подключиться к базе данных', { message: error.message });
    process.exit(1);
  }

  // Passenger передаёт путь к сокету в process.env.PORT.
  server = app.listen(config.port, () => {
    logger.info('Courier Service запущен', {
      port: config.port,
      environment: config.env,
      docs: `${config.appBaseUrl}/api-docs`,
      mapsProvider: config.maps.provider,
    });
  });

  startScheduler();
}

function shutdown(signal) {
  logger.info('Получен сигнал завершения, останавливаем сервис', { signal });
  stopScheduler();
  if (!server) {
    process.exit(0);
    return;
  }
  server.close(() => {
    sequelize
      .close()
      .catch(() => {})
      .finally(() => process.exit(0));
  });
  // Принудительное завершение, если соединения не закрылись за 10 секунд.
  setTimeout(() => process.exit(0), 10000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

bootstrap();

module.exports = { bootstrap, shutdown };

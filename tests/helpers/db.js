'use strict';

/** Применение миграций в тестовой БД и очистка таблиц между тестами. */
const fs = require('fs');
const path = require('path');

const { sequelize } = require('../../src/db/models');

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'src', 'db', 'migrations');

/**
 * Применяет миграции так же, как sequelize-cli, но без CLI:
 * тесты проверяют именно миграции, а не sync({ force: true }).
 */
async function runMigrations() {
  const queryInterface = sequelize.getQueryInterface();
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.js'))
    .sort();

  for (const file of files) {
    // eslint-disable-next-line global-require, import/no-dynamic-require
    const migration = require(path.join(MIGRATIONS_DIR, file));
    // eslint-disable-next-line no-await-in-loop
    await migration.up(queryInterface, sequelize.constructor);
  }
}

async function truncateAll() {
  const tables = ['outbox_events', 'processed_events', 'deliveries', 'couriers'];
  for (const table of tables) {
    // eslint-disable-next-line no-await-in-loop
    await sequelize.query(`DELETE FROM ${table}`);
  }
}

module.exports = { runMigrations, truncateAll };

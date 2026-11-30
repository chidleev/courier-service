'use strict';

/**
 * Применение миграций без sequelize-cli.
 * Нужен на хостинге, где установлены только production-зависимости.
 * Использование: npm run db:migrate:prod
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');

const { sequelize, Sequelize } = require('../src/db/models');
const logger = require('../src/utils/logger');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'src', 'db', 'migrations');
const META_TABLE = 'SequelizeMeta';

async function ensureMetaTable(queryInterface) {
  try {
    await queryInterface.createTable(META_TABLE, {
      name: { type: Sequelize.STRING(255), allowNull: false, primaryKey: true },
    });
  } catch (error) {
    if (!/already exists/i.test(error.message)) throw error;
  }
}

async function appliedMigrations() {
  // В PostgreSQL незакавыченный идентификатор приводится к нижнему регистру,
  // поэтому таблица SequelizeMeta должна указываться в кавычках.
  const rows = await sequelize.query(`SELECT name FROM "${META_TABLE}"`, {
    type: Sequelize.QueryTypes.SELECT,
  });
  return new Set(rows.map((row) => row.name));
}

async function main() {
  const queryInterface = sequelize.getQueryInterface();
  await sequelize.authenticate();
  await ensureMetaTable(queryInterface);

  const applied = await appliedMigrations();
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.js'))
    .sort();

  let executed = 0;
  for (const file of files) {
    if (applied.has(file)) {
      logger.info('Миграция уже применена', { file });
      continue;
    }

    // eslint-disable-next-line global-require, import/no-dynamic-require
    const migration = require(path.join(MIGRATIONS_DIR, file));
    logger.info('Применение миграции', { file });
    await migration.up(queryInterface, Sequelize);
    await sequelize.query(`INSERT INTO "${META_TABLE}" (name) VALUES (:name)`, {
      replacements: { name: file },
    });
    executed += 1;
  }

  logger.info('Миграции завершены', { executed, total: files.length });
  await sequelize.close();
}

main().catch(async (error) => {
  logger.error('Ошибка применения миграций', { message: error.message, stack: error.stack });
  await sequelize.close().catch(() => {});
  process.exit(1);
});

'use strict';

/**
 * Конфигурация для sequelize-cli (миграции и сиды).
 * Приложение использует тот же набор переменных через src/config/database.js.
 */
require('dotenv').config();

const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const dialect = (process.env.DATABASE_DIALECT || 'sqlite').toLowerCase();
const storage = process.env.DATABASE_STORAGE || './data/courier.sqlite';
const absoluteStorage = path.isAbsolute(storage) ? storage : path.join(ROOT_DIR, storage);

const common = {
  logging: false,
  define: {
    underscored: true,
    freezeTableName: false,
  },
};

const sqlite = {
  ...common,
  dialect: 'sqlite',
  storage: absoluteStorage,
};

const postgres = {
  ...common,
  dialect: 'postgres',
  url: process.env.DATABASE_URL,
};

function forEnv(storageOverride) {
  if (dialect === 'sqlite') {
    return { ...sqlite, storage: storageOverride || absoluteStorage };
  }
  return postgres;
}

module.exports = {
  development: forEnv(),
  test: forEnv(':memory:'),
  production: forEnv(),
};

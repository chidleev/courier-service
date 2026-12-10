'use strict';

/**
 * Создание единственного экземпляра Sequelize на всё приложение.
 * Диалект выбирается переменной DATABASE_DIALECT: SQLite для локальной
 * разработки и тестов (:memory:), PostgreSQL для хостинга.
 */
const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');

const config = require('./index');

function buildSequelize() {
  const options = {
    logging: config.database.logging ? (message) => console.log(`[sql] ${message}`) : false,
    define: {
      underscored: true,
      freezeTableName: false,
    },
    pool: {
      max: 5,
      min: 0,
      idle: 10000,
    },
  };

  if (config.database.dialect === 'postgres') {
    if (!config.database.url) {
      throw new Error('DATABASE_DIALECT=postgres требует DATABASE_URL');
    }
    return new Sequelize(config.database.url, { ...options, dialect: 'postgres' });
  }

  const storage = config.database.storage;
  if (storage !== ':memory:') {
    fs.mkdirSync(path.dirname(storage), { recursive: true });
  }
  return new Sequelize({
    ...options,
    dialect: 'sqlite',
    storage,
  });
}

const sequelize = buildSequelize();

module.exports = { sequelize, Sequelize };

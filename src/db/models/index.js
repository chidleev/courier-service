'use strict';

/**
 * Инициализация моделей Sequelize и их связей.
 * Courier 1→N Delivery; OutboxEvent и ProcessedEvent существуют
 * независимо и используются для обмена событиями с Order Service.
 */
const { sequelize, Sequelize } = require('../../config/database');

const Courier = require('./courier')(sequelize, Sequelize.DataTypes);
const Delivery = require('./delivery')(sequelize, Sequelize.DataTypes);
const OutboxEvent = require('./outboxEvent')(sequelize, Sequelize.DataTypes);
const ProcessedEvent = require('./processedEvent')(sequelize, Sequelize.DataTypes);

const models = { Courier, Delivery, OutboxEvent, ProcessedEvent };

Object.values(models).forEach((model) => {
  if (typeof model.associate === 'function') {
    model.associate(models);
  }
});

module.exports = {
  ...models,
  sequelize,
  Sequelize,
};

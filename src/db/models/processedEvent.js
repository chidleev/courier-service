'use strict';

/**
 * processed_events: идентификаторы уже обработанных входящих webhook.
 * Первичный ключ event_id обеспечивает идемпотентность на уровне БД:
 * повторная вставка того же события завершается ошибкой уникальности.
 */
module.exports = (sequelize, DataTypes) => {
  const ProcessedEvent = sequelize.define(
    'ProcessedEvent',
    {
      eventId: {
        type: DataTypes.UUID,
        primaryKey: true,
        field: 'event_id',
      },
      eventType: {
        type: DataTypes.STRING(40),
        allowNull: false,
        field: 'event_type',
      },
      orderId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'order_id',
      },
      processedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: 'processed_at',
      },
    },
    {
      tableName: 'processed_events',
      underscored: true,
      timestamps: false,
      indexes: [{ fields: ['order_id'] }],
    }
  );

  return ProcessedEvent;
};

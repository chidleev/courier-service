'use strict';

/**
 * Запись журнала outbox_events: исходящее событие для Order Service.
 * Событие создаётся в одной транзакции с изменением доставки, а отправляется
 * планировщиком. attempts/nextRetryAt/lastError хранят состояние повторов.
 */
const { OutboxStatus } = require('../../domain/enums');

module.exports = (sequelize, DataTypes) => {
  const OutboxEvent = sequelize.define(
    'OutboxEvent',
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
        allowNull: false,
        field: 'order_id',
      },
      deliveryId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'delivery_id',
      },
      payload: {
        type: DataTypes.JSON,
        allowNull: false,
      },
      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: OutboxStatus.PENDING,
        validate: {
          isIn: {
            args: [Object.values(OutboxStatus)],
            msg: 'Недопустимый статус события',
          },
        },
      },
      attempts: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      nextRetryAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'next_retry_at',
      },
      sentAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'sent_at',
      },
      lastError: {
        type: DataTypes.STRING(500),
        allowNull: true,
        field: 'last_error',
      },
    },
    {
      tableName: 'outbox_events',
      underscored: true,
      updatedAt: false,
      indexes: [
        { fields: ['status'] },
        { fields: ['next_retry_at'] },
      ],
    }
  );

  return OutboxEvent;
};

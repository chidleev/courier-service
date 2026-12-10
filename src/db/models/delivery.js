'use strict';

/**
 * Модель доставки: адреса, рассчитанный маршрут, назначенный курьер,
 * текущий статус и отметки времени каждого этапа.
 */
const { DeliveryStatus } = require('../../domain/enums');

module.exports = (sequelize, DataTypes) => {
  const Delivery = sequelize.define(
    'Delivery',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      orderId: {
        type: DataTypes.UUID,
        allowNull: false,
        unique: true,
        field: 'order_id',
        validate: { isUUID: 4 },
      },
      courierId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'courier_id',
      },
      pickupAddress: {
        type: DataTypes.STRING(255),
        allowNull: false,
        field: 'pickup_address',
      },
      pickupLatitude: {
        type: DataTypes.DECIMAL(9, 6),
        allowNull: true,
        field: 'pickup_latitude',
        get() {
          const value = this.getDataValue('pickupLatitude');
          return value === null || value === undefined ? null : Number(value);
        },
      },
      pickupLongitude: {
        type: DataTypes.DECIMAL(9, 6),
        allowNull: true,
        field: 'pickup_longitude',
        get() {
          const value = this.getDataValue('pickupLongitude');
          return value === null || value === undefined ? null : Number(value);
        },
      },
      deliveryAddress: {
        type: DataTypes.STRING(255),
        allowNull: false,
        field: 'delivery_address',
      },
      deliveryLatitude: {
        type: DataTypes.DECIMAL(9, 6),
        allowNull: false,
        field: 'delivery_latitude',
        get() {
          return Number(this.getDataValue('deliveryLatitude'));
        },
      },
      deliveryLongitude: {
        type: DataTypes.DECIMAL(9, 6),
        allowNull: false,
        field: 'delivery_longitude',
        get() {
          return Number(this.getDataValue('deliveryLongitude'));
        },
      },
      distanceMeters: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'distance_meters',
      },
      courierToPickupMeters: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'courier_to_pickup_meters',
      },
      estimatedMinutes: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'estimated_minutes',
      },
      routeDurationSeconds: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'route_duration_seconds',
      },
      routeGeometry: {
        type: DataTypes.JSON,
        allowNull: true,
        field: 'route_geometry',
      },
      routeProvider: {
        type: DataTypes.STRING(20),
        allowNull: true,
        field: 'route_provider',
      },
      status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: DeliveryStatus.SEARCHING_COURIER,
        validate: {
          isIn: {
            args: [Object.values(DeliveryStatus)],
            msg: 'Недопустимый статус доставки',
          },
        },
      },
      cancelReason: {
        type: DataTypes.STRING(255),
        allowNull: true,
        field: 'cancel_reason',
      },
      searchDeadlineAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'search_deadline_at',
      },
      assignedAt: { type: DataTypes.DATE, allowNull: true, field: 'assigned_at' },
      acceptedAt: { type: DataTypes.DATE, allowNull: true, field: 'accepted_at' },
      pickedUpAt: { type: DataTypes.DATE, allowNull: true, field: 'picked_up_at' },
      startedAt: { type: DataTypes.DATE, allowNull: true, field: 'started_at' },
      completedAt: { type: DataTypes.DATE, allowNull: true, field: 'completed_at' },
      cancelledAt: { type: DataTypes.DATE, allowNull: true, field: 'cancelled_at' },
    },
    {
      tableName: 'deliveries',
      underscored: true,
      indexes: [
        { fields: ['order_id'], unique: true },
        { fields: ['status'] },
        { fields: ['courier_id'] },
      ],
    }
  );

  Delivery.associate = ({ Courier }) => {
    Delivery.belongsTo(Courier, {
      as: 'courier',
      foreignKey: 'courierId',
      onDelete: 'SET NULL',
    });
  };

  /** Сериализация для API: курьер отдаётся кратко, без хеша пароля. */
  Delivery.prototype.toJSON = function toJSON() {
    const values = { ...this.get({ plain: true }) };
    if (values.courier) {
      values.courier = {
        id: values.courier.id,
        name: values.courier.name,
        phone: values.courier.phone,
        status: values.courier.status,
      };
    }
    return values;
  };

  return Delivery;
};

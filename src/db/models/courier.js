'use strict';

/**
 * Модель курьера: учётные данные, рабочий статус и последние координаты.
 * Пароль хранится только в виде хеша; наружу отдаётся через toPublicJSON().
 */
const { CourierStatus } = require('../../domain/enums');

module.exports = (sequelize, DataTypes) => {
  const Courier = sequelize.define(
    'Courier',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      name: {
        type: DataTypes.STRING(120),
        allowNull: false,
        validate: {
          notEmpty: { msg: 'Имя курьера обязательно' },
          len: { args: [2, 120], msg: 'Имя должно содержать от 2 до 120 символов' },
        },
      },
      phone: {
        type: DataTypes.STRING(20),
        allowNull: false,
        unique: true,
        validate: {
          is: {
            args: /^\+?[0-9]{10,15}$/,
            msg: 'Телефон должен содержать 10–15 цифр и может начинаться с +',
          },
        },
      },
      passwordHash: {
        type: DataTypes.STRING(100),
        allowNull: false,
        field: 'password_hash',
      },
      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: CourierStatus.OFFLINE,
        validate: {
          isIn: {
            args: [Object.values(CourierStatus)],
            msg: 'Недопустимый статус курьера',
          },
        },
      },
      latitude: {
        type: DataTypes.DECIMAL(9, 6),
        allowNull: true,
        get() {
          const value = this.getDataValue('latitude');
          return value === null || value === undefined ? null : Number(value);
        },
      },
      longitude: {
        type: DataTypes.DECIMAL(9, 6),
        allowNull: true,
        get() {
          const value = this.getDataValue('longitude');
          return value === null || value === undefined ? null : Number(value);
        },
      },
      locationUpdatedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'location_updated_at',
      },
    },
    {
      tableName: 'couriers',
      underscored: true,
      indexes: [
        { fields: ['status'] },
        { fields: ['phone'], unique: true },
      ],
    }
  );

  Courier.associate = ({ Delivery }) => {
    Courier.hasMany(Delivery, {
      as: 'deliveries',
      foreignKey: 'courierId',
      onDelete: 'SET NULL',
    });
  };

  /** Публичное представление курьера: без хеша пароля. */
  Courier.prototype.toPublicJSON = function toPublicJSON() {
    const {
      id,
      name,
      phone,
      status,
      latitude,
      longitude,
      locationUpdatedAt,
      createdAt,
      updatedAt,
    } = this.get({ plain: true });

    return {
      id,
      name,
      phone,
      status,
      location: {
        latitude,
        longitude,
        updatedAt: locationUpdatedAt,
      },
      createdAt,
      updatedAt,
    };
  };

  return Courier;
};

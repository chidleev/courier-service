'use strict';

const { Op, fn, col } = require('sequelize');
const { Courier } = require('../db/models');
const { CourierStatus } = require('../domain/enums');

/** Доступ к данным курьеров. */
const courierRepository = {
  /** Курьер по первичному ключу. */
  findById(id, options = {}) {
    return Courier.findByPk(id, options);
  },

  /** Курьер с блокировкой строки (SELECT ... FOR UPDATE) внутри транзакции. */
  findByIdForUpdate(id, transaction) {
    return Courier.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
  },

  /** Поиск по нормализованному телефону (используется при входе и регистрации). */
  findByPhone(phone, options = {}) {
    return Courier.findOne({ where: { phone }, ...options });
  },

  create(data, options = {}) {
    return Courier.create(data, options);
  },

  /** Курьеры, готовые принять доставку: на смене и с известными координатами. */
  findAvailable() {
    return Courier.findAll({
      where: {
        status: CourierStatus.AVAILABLE,
        latitude: { [Op.ne]: null },
        longitude: { [Op.ne]: null },
      },
    });
  },

  /** Количество курьеров в каждом статусе: { OFFLINE: n, AVAILABLE: n, BUSY: n }. */
  async countByStatus() {
    const rows = await Courier.findAll({
      attributes: ['status', [fn('COUNT', col('id')), 'count']],
      group: ['status'],
      raw: true,
    });
    return rows.reduce((acc, row) => ({ ...acc, [row.status]: Number(row.count) }), {});
  },
};

module.exports = courierRepository;

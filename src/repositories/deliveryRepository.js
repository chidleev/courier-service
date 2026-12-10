'use strict';

const { Op } = require('sequelize');
const { Delivery, Courier } = require('../db/models');
const { DeliveryStatus, ACTIVE_DELIVERY_STATUSES } = require('../domain/enums');

/**
 * Курьер подключается left join-ом (required: false), чтобы доставка без
 * курьера – например, в состоянии SEARCHING_COURIER – не исчезала из выборки.
 */
const COURIER_INCLUDE = {
  model: Courier,
  as: 'courier',
  attributes: ['id', 'name', 'phone', 'status'],
  required: false,
};

/** Доступ к данным доставок. */
const deliveryRepository = {
  /** Доставка по id вместе с краткой карточкой курьера. */
  findById(id, options = {}) {
    return Delivery.findByPk(id, { include: [COURIER_INCLUDE], ...options });
  },

  /** Доставка с блокировкой строки: защита от параллельных действий курьеров. */
  findByIdForUpdate(id, transaction) {
    return Delivery.findByPk(id, {
      include: [COURIER_INCLUDE],
      transaction,
      // В PostgreSQL FOR UPDATE нельзя применить к nullable-стороне LEFT JOIN,
      // поэтому блокировка ограничивается таблицей deliveries.
      lock: { level: transaction.LOCK.UPDATE, of: Delivery },
    });
  },

  /** Доставка по orderId: один заказ – максимум одна доставка. */
  findByOrderId(orderId, options = {}) {
    return Delivery.findOne({
      where: { orderId },
      include: [COURIER_INCLUDE],
      ...options,
    });
  },

  /** Блокировка доставки по orderId для идемпотентной обработки webhook. */
  findByOrderIdForUpdate(orderId, transaction) {
    return Delivery.findOne({
      where: { orderId },
      include: [COURIER_INCLUDE],
      transaction,
      // Блокировка только строки deliveries, иначе PostgreSQL отвергает
      // FOR UPDATE для LEFT JOIN с couriers.
      lock: { level: transaction.LOCK.UPDATE, of: Delivery },
    });
  },

  create(data, options = {}) {
    return Delivery.create(data, options);
  },

  /** Доставки без курьера – доступны всем курьерам на смене. */
  async listAvailable({ limit, offset }) {
    const { rows, count } = await Delivery.findAndCountAll({
      where: { status: DeliveryStatus.SEARCHING_COURIER },
      order: [['createdAt', 'ASC']],
      limit,
      offset,
    });
    return { items: rows, total: count };
  },

  /** Активная доставка курьера: COURIER_ASSIGNED, PICKED_UP или DELIVERING. */
  findCurrentForCourier(courierId, options = {}) {
    return Delivery.findOne({
      where: {
        courierId,
        status: { [Op.in]: ACTIVE_DELIVERY_STATUSES },
      },
      include: [COURIER_INCLUDE],
      order: [['createdAt', 'DESC']],
      ...options,
    });
  },

  /** История доставок курьера с необязательным фильтром по статусу. */
  async listForCourier(courierId, { limit, offset, status }) {
    const where = { courierId };
    if (status) where.status = status;
    const { rows, count } = await Delivery.findAndCountAll({
      where,
      include: [COURIER_INCLUDE],
      order: [['createdAt', 'DESC']],
      limit,
      offset,
    });
    return { items: rows, total: count };
  },

  /** Доставки, у которых истёк срок поиска курьера. */
  listExpiredSearch(now) {
    return Delivery.findAll({
      where: {
        status: DeliveryStatus.SEARCHING_COURIER,
        searchDeadlineAt: { [Op.lte]: now },
      },
    });
  },

  /** Доставки в поиске курьера (для повторного подбора). */
  listSearching() {
    return Delivery.findAll({
      where: { status: DeliveryStatus.SEARCHING_COURIER },
      order: [['createdAt', 'ASC']],
    });
  },

  /** Служебный список всех доставок (для мониторинга и отладки). */
  async listAll({ limit, offset, status }) {
    const where = {};
    if (status) where.status = status;
    const { rows, count } = await Delivery.findAndCountAll({
      where,
      include: [COURIER_INCLUDE],
      order: [['createdAt', 'DESC']],
      limit,
      offset,
    });
    return { items: rows, total: count };
  },
};

module.exports = deliveryRepository;

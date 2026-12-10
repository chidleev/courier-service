'use strict';

const { Op } = require('sequelize');
const { OutboxEvent } = require('../db/models');
const { OutboxStatus } = require('../domain/enums');

/** Доступ к журналу исходящих событий. */
const outboxRepository = {
  /** Поставить событие в очередь; обычно вызывается внутри транзакции доставки. */
  create(data, options = {}) {
    return OutboxEvent.create(data, options);
  },

  findById(eventId, options = {}) {
    return OutboxEvent.findByPk(eventId, options);
  },

  /**
   * События, готовые к отправке: новые (PENDING) и неудачные (FAILED),
   * у которых наступило время следующей попытки.
   */
  findReadyForDispatch(now, maxAttempts, limit = 50) {
    return OutboxEvent.findAll({
      where: {
        status: { [Op.in]: [OutboxStatus.PENDING, OutboxStatus.FAILED] },
        attempts: { [Op.lt]: maxAttempts },
        [Op.or]: [{ nextRetryAt: null }, { nextRetryAt: { [Op.lte]: now } }],
      },
      order: [['createdAt', 'ASC']],
      limit,
    });
  },

  /** Постраничный журнал для служебного мониторинга. */
  async list({ limit, offset, status }) {
    const where = {};
    if (status) where.status = status;
    const { rows, count } = await OutboxEvent.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit,
      offset,
    });
    return { items: rows, total: count };
  },
};

module.exports = outboxRepository;

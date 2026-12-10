'use strict';

/**
 * Transactional Outbox: событие сначала сохраняется в БД в той же транзакции,
 * что и изменение доставки, а затем планировщик отправляет его в Order Service.
 * Неудачные отправки повторяются с экспоненциальной задержкой и тем же eventId.
 */
const { randomUUID } = require('crypto');

const outboxRepository = require('../repositories/outboxRepository');
const orderServiceClient = require('../integrations/orderServiceClient');
const config = require('../config');
const logger = require('../utils/logger');
const { OutboxStatus } = require('../domain/enums');

/**
 * Создаёт объект события DomainEvent единой структуры:
 * eventId, eventType, occurredAt, payload.
 */
function buildEvent(eventType, payload) {
  return {
    eventId: randomUUID(),
    eventType,
    occurredAt: new Date().toISOString(),
    payload,
  };
}

function backoffDelayMs(attempts) {
  const exponent = Math.max(attempts - 1, 0);
  const delay = config.outbox.baseRetryDelayMs * 2 ** exponent;
  return Math.min(delay, config.outbox.maxRetryDelayMs);
}

let dispatching = false;

const outboxService = {
  buildEvent,

  /**
   * Сохраняет событие в outbox_events в той же транзакции, что и изменение доставки.
   * Возвращает созданную запись.
   */
  enqueue(event, { transaction } = {}) {
    return outboxRepository.create(
      {
        eventId: event.eventId,
        eventType: event.eventType,
        orderId: event.payload.orderId,
        deliveryId: event.payload.deliveryId,
        payload: event,
        status: OutboxStatus.PENDING,
        attempts: 0,
        nextRetryAt: new Date(),
      },
      { transaction }
    );
  },

  /** Отправляет одну запись журнала и обновляет её состояние. */
  async dispatchRecord(record) {
    const attempts = record.attempts + 1;
    try {
      await orderServiceClient.sendEvent(record.payload);
      await record.update({
        status: OutboxStatus.SENT,
        attempts,
        sentAt: new Date(),
        nextRetryAt: null,
        lastError: null,
      });
      return { eventId: record.eventId, status: OutboxStatus.SENT };
    } catch (error) {
      const delay = backoffDelayMs(attempts);
      await record.update({
        status: OutboxStatus.FAILED,
        attempts,
        lastError: String(error.message).slice(0, 500),
        nextRetryAt: new Date(Date.now() + delay),
      });
      return {
        eventId: record.eventId,
        status: OutboxStatus.FAILED,
        attempts,
        nextRetryAt: new Date(Date.now() + delay).toISOString(),
      };
    }
  },

  /**
   * Отправляет все готовые события. Планировщик вызывает метод по таймеру;
   * повторный запуск во время отправки игнорируется.
   */
  async dispatchPending() {
    if (dispatching) return { skipped: true, processed: 0 };
    dispatching = true;

    try {
      const records = await outboxRepository.findReadyForDispatch(
        new Date(),
        config.outbox.maxAttempts
      );

      const results = [];
      for (const record of records) {
        // eslint-disable-next-line no-await-in-loop
        results.push(await this.dispatchRecord(record));
      }

      if (results.length) {
        logger.info('Обработка очереди outbox завершена', { processed: results.length });
      }
      return { skipped: false, processed: results.length, results };
    } finally {
      dispatching = false;
    }
  },
};

module.exports = outboxService;

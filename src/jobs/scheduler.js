'use strict';

const config = require('../config');
const logger = require('../utils/logger');
const outboxService = require('../services/outboxService');
const assignmentService = require('../services/assignmentService');
const deliveryRepository = require('../repositories/deliveryRepository');
const deliveryService = require('../services/deliveryService');

/**
 * Фоновые задачи микросервиса:
 *  1) отправка накопленных событий из outbox_events;
 *  2) повторный подбор курьера для доставок в состоянии SEARCHING_COURIER;
 *  3) отмена доставок, для которых истекло время поиска курьера.
 */
const timers = [];

/** Задача 1: отправить готовые записи outbox_events в Order Service. */
async function dispatchOutbox() {
  try {
    await outboxService.dispatchPending();
  } catch (error) {
    logger.error('Ошибка отправки очереди outbox', { message: error.message });
  }
}

/** Задача 2: повторить подбор курьера для доставок в SEARCHING_COURIER. */
async function retryAssignments() {
  try {
    const result = await assignmentService.retrySearchingDeliveries();
    if (result.assigned > 0) {
      logger.info('Повторный подбор курьеров завершён', result);
    }
  } catch (error) {
    logger.error('Ошибка повторного подбора курьера', { message: error.message });
  }
}

/** Задача 3: отменить доставки, у которых истёк searchDeadlineAt. */
async function cancelExpiredSearches() {
  try {
    const expired = await deliveryRepository.listExpiredSearch(new Date());
    for (const delivery of expired) {
      // eslint-disable-next-line no-await-in-loop
      const cancelled = await deliveryService.cancelBecauseCourierNotFound(delivery.id);
      if (cancelled) {
        logger.warn('Доставка отменена: курьер не найден за отведённое время', {
          deliveryId: cancelled.id,
          orderId: cancelled.orderId,
        });
      }
    }
  } catch (error) {
    logger.error('Ошибка проверки времени поиска курьера', { message: error.message });
  }
}

/** Запускает три интервала; в тестах SCHEDULER_ENABLED=false. */
function startScheduler() {
  if (!config.scheduler.enabled || timers.length) {
    return false;
  }

  timers.push(
    setInterval(dispatchOutbox, config.outbox.dispatchIntervalMs),
    setInterval(retryAssignments, config.scheduler.assignmentIntervalMs),
    setInterval(cancelExpiredSearches, config.scheduler.searchTimeoutCheckIntervalMs)
  );
  timers.forEach((timer) => timer.unref());

  // Первый запуск – сразу после старта, чтобы не ждать интервал.
  setImmediate(() => {
    dispatchOutbox();
    retryAssignments();
    cancelExpiredSearches();
  });

  logger.info('Планировщик запущен', {
    outboxIntervalMs: config.outbox.dispatchIntervalMs,
    assignmentIntervalMs: config.scheduler.assignmentIntervalMs,
    searchTimeoutCheckIntervalMs: config.scheduler.searchTimeoutCheckIntervalMs,
  });

  return true;
}

/** Останавливает все таймеры при завершении процесса. */
function stopScheduler() {
  while (timers.length) {
    clearInterval(timers.pop());
  }
}

module.exports = {
  startScheduler,
  stopScheduler,
  dispatchOutbox,
  retryAssignments,
  cancelExpiredSearches,
};

'use strict';

/**
 * Обработка входящих webhook Order Service. Гарантирует идемпотентность:
 * повторный eventId не обрабатывается, повторный orderId не создаёт вторую
 * доставку. Для OrderReady доставка создаётся и сразу передаётся в prepare()
 * (маршрут + подбор курьера), для OrderCancelled – отменяется существующая.
 */
const { sequelize } = require('../db/models');
const deliveryRepository = require('../repositories/deliveryRepository');
const processedEventRepository = require('../repositories/processedEventRepository');
const deliveryService = require('./deliveryService');
const logger = require('../utils/logger');
const { DeliveryStatus } = require('../domain/enums');

function isUniqueViolation(error) {
  return (
    error.name === 'SequelizeUniqueConstraintError' ||
    error.name === 'UniqueConstraintError' ||
    /unique/i.test(error.message)
  );
}

function buildDeliveryAttributes(payload) {
  return {
    orderId: payload.orderId,
    pickupAddress: payload.pickupAddress,
    pickupLatitude: payload.pickupLatitude,
    pickupLongitude: payload.pickupLongitude,
    deliveryAddress: payload.deliveryAddress,
    deliveryLatitude: payload.deliveryLatitude,
    deliveryLongitude: payload.deliveryLongitude,
    status: DeliveryStatus.SEARCHING_COURIER,
    searchDeadlineAt: deliveryService.buildSearchDeadline(),
  };
}

async function markProcessed(event, transaction) {
  try {
    await processedEventRepository.create(
      {
        eventId: event.eventId,
        eventType: event.eventType,
        orderId: event.payload.orderId,
        processedAt: new Date(),
      },
      { transaction }
    );
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

const webhookService = {
  /**
   * OrderReady: создаёт доставку один раз на заказ.
   * Повторный webhook с тем же eventId или orderId возвращает уже созданную доставку.
   */
  async handleOrderReady(event) {
    const { orderId } = event.payload;

    if (await processedEventRepository.exists(event.eventId)) {
      const delivery = await deliveryRepository.findByOrderId(orderId);
      logger.info('Повторный webhook OrderReady проигнорирован', { eventId: event.eventId });
      return { delivery, created: false, duplicate: true };
    }

    let created = false;
    let delivery;

    try {
      delivery = await sequelize.transaction(async (transaction) => {
        let current = await deliveryRepository.findByOrderIdForUpdate(orderId, transaction);

        if (!current) {
          current = await deliveryRepository.create(buildDeliveryAttributes(event.payload), {
            transaction,
          });
          created = true;
        }

        await processedEventRepository.create(
          {
            eventId: event.eventId,
            eventType: event.eventType,
            orderId,
            processedAt: new Date(),
          },
          { transaction }
        );

        return current;
      });
    } catch (error) {
      // Гонка двух одинаковых webhook: доставка или событие уже созданы.
      if (isUniqueViolation(error)) {
        delivery = await deliveryRepository.findByOrderId(orderId);
        await markProcessed(event);
        logger.warn('Параллельный webhook OrderReady обработан как повторный', {
          eventId: event.eventId,
          orderId,
        });
        return { delivery, created: false, duplicate: true };
      }
      throw error;
    }

    if (created) {
      delivery = await deliveryService.prepare(delivery);
    }

    return { delivery, created, duplicate: !created };
  },

  /**
   * OrderCancelled: отменяет существующую доставку и освобождает курьера.
   * Если доставка ещё не создана, событие просто фиксируется как обработанное.
   */
  async handleOrderCancelled(event) {
    const { orderId } = event.payload;
    const reason = event.payload.reason || 'Заказ отменён в Order Service';

    if (await processedEventRepository.exists(event.eventId)) {
      const delivery = await deliveryRepository.findByOrderId(orderId);
      logger.info('Повторный webhook OrderCancelled проигнорирован', { eventId: event.eventId });
      return {
        delivery,
        cancelled: delivery?.status === DeliveryStatus.CANCELLED,
        duplicate: true,
      };
    }

    const delivery = await deliveryService.cancelByOrderCancelled(orderId, reason);
    await markProcessed(event);

    return {
      delivery,
      cancelled: delivery?.status === DeliveryStatus.CANCELLED,
      duplicate: false,
    };
  },
};

module.exports = webhookService;

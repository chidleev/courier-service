'use strict';

/**
 * Бизнес-логика доставки: проверка прав курьера, переходы статусов,
 * фиксация этапов и постановка исходящих событий в outbox.
 * Все изменения состояния выполняются в транзакции с блокировкой строки
 * доставки, чтобы два запроса не перевели её через один и тот же этап.
 */
const { sequelize } = require('../db/models');
const config = require('../config');
const deliveryRepository = require('../repositories/deliveryRepository');
const courierRepository = require('../repositories/courierRepository');
const outboxService = require('./outboxService');
const assignmentService = require('./assignmentService');
const { ConflictError, ForbiddenError, NotFoundError } = require('../domain/errors');
const {
  CourierStatus,
  DeliveryStatus,
  EventType,
  TERMINAL_DELIVERY_STATUSES,
} = require('../domain/enums');
const { canDeliveryTransition } = require('../domain/transitions');
const logger = require('../utils/logger');

/** Проверяет переход статуса по таблице DELIVERY_TRANSITIONS; иначе 409. */
function assertTransition(delivery, nextStatus) {
  if (!canDeliveryTransition(delivery.status, nextStatus)) {
    throw new ConflictError(
      'STATUS_TRANSITION_NOT_ALLOWED',
      `Переход ${delivery.status} → ${nextStatus} недопустим`
    );
  }
}

/** Проверяет, что доставка назначена именно этому курьеру; иначе 409 или 403. */
function assertOwnership(delivery, courierId) {
  if (!delivery.courierId) {
    throw new ConflictError('DELIVERY_NOT_ASSIGNED', 'Доставка ещё не назначена курьеру');
  }
  if (delivery.courierId !== courierId) {
    throw new ForbiddenError('Доставка назначена другому курьеру');
  }
}

/** COMPLETED и CANCELLED – конечные состояния, менять их нельзя. */
function isTerminal(delivery) {
  return TERMINAL_DELIVERY_STATUSES.includes(delivery.status);
}

/** Освобождает курьера после завершения или отмены доставки. */
async function releaseCourier(courierId, transaction) {
  if (!courierId) return;
  const courier = await courierRepository.findByIdForUpdate(courierId, transaction);
  if (courier && courier.status === CourierStatus.BUSY) {
    courier.status = CourierStatus.AVAILABLE;
    await courier.save({ transaction });
  }
}

/**
 * Общая логика отмены внутри уже открытой транзакции: статус CANCELLED,
 * причина, освобождение курьера и (по флагу) событие DeliveryCancelled.
 */
async function cancelInsideTransaction(delivery, reason, transaction, { emitEvent }) {
  delivery.status = DeliveryStatus.CANCELLED;
  delivery.cancelReason = reason;
  delivery.cancelledAt = new Date();
  await delivery.save({ transaction });

  await releaseCourier(delivery.courierId, transaction);

  if (emitEvent) {
    const event = outboxService.buildEvent(EventType.DELIVERY_CANCELLED, {
      orderId: delivery.orderId,
      deliveryId: delivery.id,
      courierId: delivery.courierId,
      reason,
      cancelledAt: delivery.cancelledAt.toISOString(),
    });
    await outboxService.enqueue(event, { transaction });
  }

  return delivery;
}

const deliveryService = {
  /** Доставка по id без проверки прав – для внутренних вызовов. */
  async getById(deliveryId) {
    const delivery = await deliveryRepository.findById(deliveryId);
    if (!delivery) throw new NotFoundError('Доставка не найдена');
    return delivery;
  },

  /**
   * Проверка доступа: курьер видит доступные (без курьера) доставки
   * и только те, что назначены ему.
   */
  async getForCourier(deliveryId, courierId) {
    const delivery = await deliveryRepository.findById(deliveryId);
    if (!delivery) throw new NotFoundError('Доставка не найдена');

    const isAvailable = delivery.status === DeliveryStatus.SEARCHING_COURIER;
    const isOwn = delivery.courierId === courierId;

    if (!isAvailable && !isOwn) {
      throw new ForbiddenError('Доставка назначена другому курьеру');
    }
    return delivery;
  },

  /** Доставки, ожидающие курьера. */
  async listAvailable({ limit, offset }) {
    return deliveryRepository.listAvailable({ limit, offset });
  },

  /** Текущая активная доставка курьера либо null. */
  async getCurrentForCourier(courierId) {
    return deliveryRepository.findCurrentForCourier(courierId);
  },

  /** История доставок курьера. */
  async listForCourier(courierId, { limit, offset, status }) {
    return deliveryRepository.listForCourier(courierId, { limit, offset, status });
  },

  /** Расчёт маршрута и попытка назначить курьера после создания доставки. */
  async prepare(delivery) {
    try {
      await assignmentService.assignNearestCourier(delivery);
    } catch (error) {
      logger.warn('Доставка создана, но маршрут или курьер пока не рассчитаны', {
        deliveryId: delivery.id,
        message: error.message,
      });
    }
    return deliveryRepository.findById(delivery.id);
  },

  /** Курьер подтверждает принятие назначенной доставки (статус не меняется). */
  async accept(deliveryId, courierId) {
    return sequelize.transaction(async (transaction) => {
      const delivery = await deliveryRepository.findByIdForUpdate(deliveryId, transaction);
      if (!delivery) throw new NotFoundError('Доставка не найдена');
      assertOwnership(delivery, courierId);

      if (isTerminal(delivery)) {
        throw new ConflictError('DELIVERY_ALREADY_FINISHED', 'Доставка уже завершена или отменена');
      }
      if (delivery.status !== DeliveryStatus.COURIER_ASSIGNED) {
        throw new ConflictError(
          'STATUS_TRANSITION_NOT_ALLOWED',
          'Принять можно только назначенную доставку до получения заказа'
        );
      }

      if (!delivery.acceptedAt) {
        delivery.acceptedAt = new Date();
        await delivery.save({ transaction });
      }
      return delivery;
    });
  },

  /** Курьер подтвердил получение заказа в ресторане. */
  async markPickedUp(deliveryId, courierId) {
    return sequelize.transaction(async (transaction) => {
      const delivery = await deliveryRepository.findByIdForUpdate(deliveryId, transaction);
      if (!delivery) throw new NotFoundError('Доставка не найдена');
      assertOwnership(delivery, courierId);

      if (delivery.status === DeliveryStatus.PICKED_UP) return delivery;
      assertTransition(delivery, DeliveryStatus.PICKED_UP);

      delivery.status = DeliveryStatus.PICKED_UP;
      delivery.pickedUpAt = new Date();
      await delivery.save({ transaction });

      const event = outboxService.buildEvent(EventType.DELIVERY_PICKED_UP, {
        orderId: delivery.orderId,
        deliveryId: delivery.id,
        courierId,
        pickedUpAt: delivery.pickedUpAt.toISOString(),
      });
      await outboxService.enqueue(event, { transaction });

      return delivery;
    });
  },

  /** Курьер начал движение к клиенту. */
  async startDelivery(deliveryId, courierId) {
    return sequelize.transaction(async (transaction) => {
      const delivery = await deliveryRepository.findByIdForUpdate(deliveryId, transaction);
      if (!delivery) throw new NotFoundError('Доставка не найдена');
      assertOwnership(delivery, courierId);

      if (delivery.status === DeliveryStatus.DELIVERING) return delivery;
      assertTransition(delivery, DeliveryStatus.DELIVERING);

      delivery.status = DeliveryStatus.DELIVERING;
      delivery.startedAt = new Date();
      await delivery.save({ transaction });

      const event = outboxService.buildEvent(EventType.DELIVERY_STARTED, {
        orderId: delivery.orderId,
        deliveryId: delivery.id,
        courierId,
        startedAt: delivery.startedAt.toISOString(),
      });
      await outboxService.enqueue(event, { transaction });

      return delivery;
    });
  },

  /** Заказ передан клиенту: доставка завершена, курьер снова доступен. */
  async complete(deliveryId, courierId) {
    return sequelize.transaction(async (transaction) => {
      const delivery = await deliveryRepository.findByIdForUpdate(deliveryId, transaction);
      if (!delivery) throw new NotFoundError('Доставка не найдена');
      assertOwnership(delivery, courierId);

      if (delivery.status === DeliveryStatus.COMPLETED) return delivery;
      assertTransition(delivery, DeliveryStatus.COMPLETED);

      delivery.status = DeliveryStatus.COMPLETED;
      delivery.completedAt = new Date();
      await delivery.save({ transaction });

      await releaseCourier(delivery.courierId, transaction);

      const event = outboxService.buildEvent(EventType.DELIVERY_COMPLETED, {
        orderId: delivery.orderId,
        deliveryId: delivery.id,
        courierId,
        completedAt: delivery.completedAt.toISOString(),
        estimatedMinutes: delivery.estimatedMinutes,
      });
      await outboxService.enqueue(event, { transaction });

      return delivery;
    });
  },

  /** Курьер отменяет доставку, которую не может выполнить. */
  async cancelByCourier(deliveryId, courierId, reason) {
    return sequelize.transaction(async (transaction) => {
      const delivery = await deliveryRepository.findByIdForUpdate(deliveryId, transaction);
      if (!delivery) throw new NotFoundError('Доставка не найдена');
      assertOwnership(delivery, courierId);

      if (isTerminal(delivery)) {
        throw new ConflictError('DELIVERY_ALREADY_FINISHED', 'Доставка уже завершена или отменена');
      }

      return cancelInsideTransaction(delivery, reason, transaction, { emitEvent: true });
    });
  },

  /**
   * Отмена по команде Order Service. Событие DeliveryCancelled обратно
   * не отправляется: инициатор отмены уже знает о результате.
   */
  async cancelByOrderCancelled(orderId, reason) {
    const existing = await deliveryRepository.findByOrderId(orderId);
    if (!existing || isTerminal(existing)) return existing;

    return sequelize.transaction(async (transaction) => {
      const delivery = await deliveryRepository.findByOrderIdForUpdate(orderId, transaction);
      if (!delivery || isTerminal(delivery)) return delivery;
      return cancelInsideTransaction(delivery, reason, transaction, { emitEvent: false });
    });
  },

  /** Отмена доставки, для которой истекло время поиска курьера. */
  async cancelBecauseCourierNotFound(deliveryId) {
    return sequelize.transaction(async (transaction) => {
      const delivery = await deliveryRepository.findByIdForUpdate(deliveryId, transaction);
      if (!delivery || delivery.status !== DeliveryStatus.SEARCHING_COURIER) return delivery;

      return cancelInsideTransaction(
        delivery,
        'Курьер не найден за отведённое время',
        transaction,
        { emitEvent: true }
      );
    });
  },

  /** Служебная информация о сроках поиска курьера. */
  buildSearchDeadline() {
    return new Date(Date.now() + config.scheduler.searchTimeoutMs);
  },
};

module.exports = deliveryService;

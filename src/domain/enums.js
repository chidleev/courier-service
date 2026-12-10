'use strict';

/** Рабочий статус курьера (перечисление CourierStatus из модели). */
const CourierStatus = Object.freeze({
  OFFLINE: 'OFFLINE',
  AVAILABLE: 'AVAILABLE',
  BUSY: 'BUSY',
});

/** Статус доставки (перечисление DeliveryStatus из модели). */
const DeliveryStatus = Object.freeze({
  SEARCHING_COURIER: 'SEARCHING_COURIER',
  COURIER_ASSIGNED: 'COURIER_ASSIGNED',
  PICKED_UP: 'PICKED_UP',
  DELIVERING: 'DELIVERING',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
});

/** Статус записи в outbox_events. */
const OutboxStatus = Object.freeze({
  PENDING: 'PENDING',
  SENT: 'SENT',
  FAILED: 'FAILED',
});

/** Типы событий обмена между Order Service и Courier Service. */
const EventType = Object.freeze({
  ORDER_READY: 'OrderReady',
  ORDER_CANCELLED: 'OrderCancelled',
  COURIER_ASSIGNED: 'CourierAssigned',
  DELIVERY_PICKED_UP: 'DeliveryPickedUp',
  DELIVERY_STARTED: 'DeliveryStarted',
  DELIVERY_COMPLETED: 'DeliveryCompleted',
  DELIVERY_CANCELLED: 'DeliveryCancelled',
});

/** Статусы, при которых доставка считается активной и показывается в /current. */
const ACTIVE_DELIVERY_STATUSES = Object.freeze([
  DeliveryStatus.COURIER_ASSIGNED,
  DeliveryStatus.PICKED_UP,
  DeliveryStatus.DELIVERING,
]);

/** Конечные статусы: из них нельзя перейти в другой статус. */
const TERMINAL_DELIVERY_STATUSES = Object.freeze([
  DeliveryStatus.COMPLETED,
  DeliveryStatus.CANCELLED,
]);

module.exports = {
  CourierStatus,
  DeliveryStatus,
  OutboxStatus,
  EventType,
  ACTIVE_DELIVERY_STATUSES,
  TERMINAL_DELIVERY_STATUSES,
};

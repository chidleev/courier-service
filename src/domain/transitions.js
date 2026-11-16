'use strict';

const { CourierStatus, DeliveryStatus } = require('./enums');

/**
 * Разрешённые переходы статусов. Вынесены в один модуль, чтобы
 * бизнес-правила из UML-модели были явными и легко тестировались.
 */
const DELIVERY_TRANSITIONS = Object.freeze({
  [DeliveryStatus.SEARCHING_COURIER]: [
    DeliveryStatus.COURIER_ASSIGNED,
    DeliveryStatus.CANCELLED,
  ],
  [DeliveryStatus.COURIER_ASSIGNED]: [
    DeliveryStatus.PICKED_UP,
    DeliveryStatus.CANCELLED,
  ],
  [DeliveryStatus.PICKED_UP]: [
    DeliveryStatus.DELIVERING,
    DeliveryStatus.CANCELLED,
  ],
  [DeliveryStatus.DELIVERING]: [
    DeliveryStatus.COMPLETED,
    DeliveryStatus.CANCELLED,
  ],
  [DeliveryStatus.COMPLETED]: [],
  [DeliveryStatus.CANCELLED]: [],
});

const COURIER_TRANSITIONS = Object.freeze({
  [CourierStatus.OFFLINE]: [CourierStatus.AVAILABLE],
  [CourierStatus.AVAILABLE]: [CourierStatus.OFFLINE, CourierStatus.BUSY],
  [CourierStatus.BUSY]: [CourierStatus.AVAILABLE],
});

function canTransition(map, from, to) {
  if (from === to) return true;
  return Array.isArray(map[from]) && map[from].includes(to);
}

function canDeliveryTransition(from, to) {
  return canTransition(DELIVERY_TRANSITIONS, from, to);
}

function canCourierTransition(from, to) {
  return canTransition(COURIER_TRANSITIONS, from, to);
}

module.exports = {
  DELIVERY_TRANSITIONS,
  COURIER_TRANSITIONS,
  canDeliveryTransition,
  canCourierTransition,
};

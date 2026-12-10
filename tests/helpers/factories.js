'use strict';

/** Фабрики тестовых данных: курьер и события Order Service с валидными полями. */
const bcrypt = require('bcryptjs');
const { Courier } = require('../../src/db/models');
const { CourierStatus } = require('../../src/domain/enums');

const DEFAULT_PASSWORD = 'Courier123!';

let phoneCounter = 0;

async function createCourier(overrides = {}) {
  phoneCounter += 1;
  const password = overrides.password || DEFAULT_PASSWORD;
  const passwordHash = await bcrypt.hash(password, 4);

  const courier = await Courier.create({
    name: overrides.name || `Курьер ${phoneCounter}`,
    phone: overrides.phone || `+7900000${String(phoneCounter).padStart(4, '0')}`,
    passwordHash,
    status: overrides.status || CourierStatus.AVAILABLE,
    latitude: overrides.latitude === undefined ? 47.215 : overrides.latitude,
    longitude: overrides.longitude === undefined ? 38.925 : overrides.longitude,
    locationUpdatedAt: new Date(),
  });

  return { courier, password };
}

/** Полезная нагрузка OrderReady с координатами Таганрога. */
function orderReadyEvent(overrides = {}) {
  const { randomUUID } = require('crypto');
  return {
    eventId: overrides.eventId || randomUUID(),
    eventType: 'OrderReady',
    occurredAt: overrides.occurredAt || new Date().toISOString(),
    payload: {
      orderId: overrides.orderId || randomUUID(),
      pickupAddress: 'ул. Петровская, 99',
      pickupLatitude: 47.2201,
      pickupLongitude: 38.921,
      deliveryAddress: 'ул. Дзержинского, 165',
      deliveryLatitude: 47.2043,
      deliveryLongitude: 38.9321,
      ...overrides.payload,
    },
  };
}

function orderCancelledEvent(orderId, overrides = {}) {
  const { randomUUID } = require('crypto');
  return {
    eventId: overrides.eventId || randomUUID(),
    eventType: 'OrderCancelled',
    occurredAt: new Date().toISOString(),
    payload: {
      orderId,
      reason: overrides.reason || 'Клиент отменил заказ',
      ...overrides.payload,
    },
  };
}

module.exports = { createCourier, orderReadyEvent, orderCancelledEvent, DEFAULT_PASSWORD };

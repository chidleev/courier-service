'use strict';

/**
 * Подбор курьера и расчёт маршрута. Алгоритм: рассчитать маршрут
 * «ресторан → клиент», получить расстояния от свободных курьеров до ресторана,
 * выбрать ближайшего в допустимом радиусе и назначить его в транзакции.
 * Если курьера нет или карты недоступны – доставка остаётся в SEARCHING_COURIER,
 * а планировщик повторит попытку позже.
 */
const config = require('../config');
const mapsService = require('./mapsService');
const outboxService = require('./outboxService');
const courierRepository = require('../repositories/courierRepository');
const deliveryRepository = require('../repositories/deliveryRepository');
const { sequelize } = require('../db/models');
const logger = require('../utils/logger');
const { haversineMeters, estimateDurationSeconds } = require('../utils/geo');
const { CourierStatus, DeliveryStatus, EventType } = require('../domain/enums');

/**
 * Рассчитывает маршрут «ресторан → клиент» и сохраняет расстояние и время.
 * Если картографический сервис недоступен, доставка остаётся без маршрута:
 * планировщик повторит расчёт, новая доставка не создаётся.
 */
async function calculateRoute(delivery) {
  if (delivery.distanceMeters && delivery.routeDurationSeconds) {
    return delivery;
  }

  if (delivery.pickupLatitude === null || delivery.pickupLongitude === null) {
    logger.warn('У доставки нет координат ресторана: маршрут не рассчитан', {
      deliveryId: delivery.id,
    });
    return delivery;
  }

  const route = await mapsService.getRoute(
    { latitude: delivery.pickupLatitude, longitude: delivery.pickupLongitude },
    { latitude: delivery.deliveryLatitude, longitude: delivery.deliveryLongitude }
  );

  delivery.distanceMeters = route.distanceMeters;
  delivery.routeDurationSeconds = route.durationSeconds;
  delivery.routeGeometry = route.geometry;
  delivery.routeProvider = route.provider;
  await delivery.save();

  return delivery;
}

/**
 * Подбирает ближайшего к ресторану свободного курьера и назначает доставку.
 * Возвращает доставку или null, если подходящего курьера сейчас нет.
 */
async function assignNearestCourier(delivery) {
  if (delivery.status !== DeliveryStatus.SEARCHING_COURIER) {
    return delivery;
  }

  await calculateRoute(delivery);

  if (!delivery.routeDurationSeconds) {
    // Без маршрута нельзя оценить время доставки – ждём следующей попытки.
    return null;
  }

  const candidates = await courierRepository.findAvailable();
  if (!candidates.length) {
    return null;
  }

  let distances;
  let durations;

  if (delivery.pickupLatitude !== null && delivery.pickupLongitude !== null) {
    const matrix = await mapsService.getMatrix(
      candidates.map((courier) => ({
        latitude: courier.latitude,
        longitude: courier.longitude,
      })),
      [{ latitude: delivery.pickupLatitude, longitude: delivery.pickupLongitude }]
    );
    distances = matrix.distances.map((row) => row[0]);
    durations = matrix.durations.map((row) => row[0]);
  } else {
    // Координаты ресторана не переданы: используем прямые расстояния.
    distances = candidates.map((courier) =>
      Math.round(
        haversineMeters(
          { latitude: courier.latitude, longitude: courier.longitude },
          { latitude: delivery.deliveryLatitude, longitude: delivery.deliveryLongitude }
        ) * config.maps.mockRoadFactor
      )
    );
    durations = distances.map((distance) =>
      estimateDurationSeconds(distance, config.maps.mockSpeedKmh)
    );
  }

  const ranked = candidates
    .map((courier, index) => ({
      courier,
      distanceToPickup: distances[index],
      durationToPickup: durations[index],
    }))
    .filter((item) => Number.isFinite(item.distanceToPickup))
    .sort((a, b) => a.distanceToPickup - b.distanceToPickup);

  if (!ranked.length || ranked[0].distanceToPickup > config.scheduler.assignMaxDistanceMeters) {
    return null;
  }

  const best = ranked[0];

  // Назначение в транзакции: проверяем, что доставка всё ещё ищет курьера,
  // а выбранный курьер всё ещё свободен.
  const assigned = await sequelize.transaction(async (transaction) => {
    const lockedDelivery = await deliveryRepository.findByIdForUpdate(delivery.id, transaction);
    if (!lockedDelivery || lockedDelivery.status !== DeliveryStatus.SEARCHING_COURIER) {
      return null;
    }

    const lockedCourier = await courierRepository.findByIdForUpdate(best.courier.id, transaction);
    if (!lockedCourier || lockedCourier.status !== CourierStatus.AVAILABLE) {
      return null;
    }

    const estimatedMinutes = Math.max(
      1,
      Math.ceil((best.durationToPickup + lockedDelivery.routeDurationSeconds) / 60)
    );

    lockedCourier.status = CourierStatus.BUSY;
    await lockedCourier.save({ transaction });

    lockedDelivery.courierId = lockedCourier.id;
    lockedDelivery.status = DeliveryStatus.COURIER_ASSIGNED;
    lockedDelivery.assignedAt = new Date();
    lockedDelivery.courierToPickupMeters = best.distanceToPickup;
    lockedDelivery.estimatedMinutes = estimatedMinutes;
    await lockedDelivery.save({ transaction });

    const event = outboxService.buildEvent(EventType.COURIER_ASSIGNED, {
      orderId: lockedDelivery.orderId,
      deliveryId: lockedDelivery.id,
      courierId: lockedCourier.id,
      courierName: lockedCourier.name,
      courierPhone: lockedCourier.phone,
      estimatedMinutes,
      distanceMeters: lockedDelivery.distanceMeters,
      courierToPickupMeters: best.distanceToPickup,
    });
    await outboxService.enqueue(event, { transaction });

    return lockedDelivery;
  });

  if (assigned) {
    logger.info('Курьер назначен на доставку', {
      deliveryId: assigned.id,
      courierId: assigned.courierId,
      estimatedMinutes: assigned.estimatedMinutes,
    });
  }

  return assigned;
}

/**
 * Пытается назначить курьера для всех доставок в состоянии поиска.
 * Вызывается планировщиком и после создания доставки.
 */
async function retrySearchingDeliveries() {
  const deliveries = await deliveryRepository.listSearching();
  let assignedCount = 0;

  for (const delivery of deliveries) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const result = await assignNearestCourier(delivery);
      if (result && result.status === DeliveryStatus.COURIER_ASSIGNED) {
        assignedCount += 1;
      }
    } catch (error) {
      logger.warn('Не удалось назначить курьера, попытка будет повторена', {
        deliveryId: delivery.id,
        message: error.message,
      });
    }
  }

  return { searched: deliveries.length, assigned: assignedCount };
}

module.exports = {
  calculateRoute,
  assignNearestCourier,
  retrySearchingDeliveries,
};

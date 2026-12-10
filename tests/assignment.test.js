'use strict';

/** Проверка подбора ближайшего курьера, радиуса назначения и таймаута поиска. */
const { createCourier, orderReadyEvent } = require('./helpers/factories');
const { sendOrderReady } = require('./helpers/api');
const assignmentService = require('../src/services/assignmentService');
const scheduler = require('../src/jobs/scheduler');
const { Delivery, Courier, OutboxEvent } = require('../src/db/models');
const { DeliveryStatus, CourierStatus, EventType } = require('../src/domain/enums');

describe('Подбор курьера и таймауты поиска', () => {
  it('назначает курьера при повторной попытке, когда он появился на смене', async () => {
    const event = orderReadyEvent();
    const created = await sendOrderReady(event).expect(200);
    expect(created.body.status).toBe(DeliveryStatus.SEARCHING_COURIER);

    await createCourier({ latitude: 47.2202, longitude: 38.9211 });

    const result = await assignmentService.retrySearchingDeliveries();
    expect(result).toEqual({ searched: 1, assigned: 1 });

    const delivery = await Delivery.findByPk(created.body.deliveryId);
    expect(delivery.status).toBe(DeliveryStatus.COURIER_ASSIGNED);
    expect(delivery.courierId).toBeTruthy();
  });

  it('не назначает курьера дальше допустимого радиуса', async () => {
    await createCourier({ latitude: 48.5, longitude: 39.5 });
    const created = await sendOrderReady(orderReadyEvent()).expect(200);

    const result = await assignmentService.retrySearchingDeliveries();

    expect(result.assigned).toBe(0);
    const delivery = await Delivery.findByPk(created.body.deliveryId);
    expect(delivery.status).toBe(DeliveryStatus.SEARCHING_COURIER);
  });

  it('учитывает только курьеров в статусе AVAILABLE', async () => {
    await createCourier({
      status: CourierStatus.BUSY,
      latitude: 47.2202,
      longitude: 38.9211,
    });

    const created = await sendOrderReady(orderReadyEvent()).expect(200);
    expect(created.body.status).toBe(DeliveryStatus.SEARCHING_COURIER);
  });

  it('отменяет доставку по истечении времени поиска курьера', async () => {
    const created = await sendOrderReady(orderReadyEvent()).expect(200);

    await Delivery.update(
      { searchDeadlineAt: new Date(Date.now() - 1000) },
      { where: { id: created.body.deliveryId } }
    );

    await scheduler.cancelExpiredSearches();

    const delivery = await Delivery.findByPk(created.body.deliveryId);
    expect(delivery.status).toBe(DeliveryStatus.CANCELLED);
    expect(delivery.cancelReason).toMatch(/не найден/i);

    const events = await OutboxEvent.findAll();
    expect(events.map((event) => event.eventType)).toEqual([EventType.DELIVERY_CANCELLED]);
  });

  it('не отменяет доставку, у которой время поиска ещё не истекло', async () => {
    const created = await sendOrderReady(orderReadyEvent()).expect(200);

    await scheduler.cancelExpiredSearches();

    const delivery = await Delivery.findByPk(created.body.deliveryId);
    expect(delivery.status).toBe(DeliveryStatus.SEARCHING_COURIER);
  });

  it('не отменяет по таймауту уже назначенную доставку', async () => {
    const { courier } = await createCourier({ latitude: 47.2202, longitude: 38.9211 });
    const created = await sendOrderReady(orderReadyEvent()).expect(200);

    expect((await Courier.findByPk(courier.id)).status).toBe(CourierStatus.BUSY);

    await Delivery.update(
      { searchDeadlineAt: new Date(Date.now() - 1000) },
      { where: { id: created.body.deliveryId } }
    );
    await scheduler.cancelExpiredSearches();

    const delivery = await Delivery.findByPk(created.body.deliveryId);
    expect(delivery.status).toBe(DeliveryStatus.COURIER_ASSIGNED);
    expect((await Courier.findByPk(courier.id)).status).toBe(CourierStatus.BUSY);
  });
});

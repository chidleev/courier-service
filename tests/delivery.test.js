'use strict';

/**
 * Интеграционные тесты доставки: создание по OrderReady, назначение курьера,
 * этапы жизненного цикла, отмена и идемпотентность webhook.
 */
const request = require('supertest');
const app = require('../src/app');
const { createCourier, orderReadyEvent, orderCancelledEvent } = require('./helpers/factories');
const { loginToken, sendOrderReady, sendOrderCancelled } = require('./helpers/api');
const { Delivery, Courier, OutboxEvent } = require('../src/db/models');
const {
  CourierStatus,
  DeliveryStatus,
  EventType,
  OutboxStatus,
} = require('../src/domain/enums');

const SERVICE_TOKEN = process.env.SERVICE_TOKEN;

async function assignedDelivery() {
  const { courier, password } = await createCourier({ latitude: 47.2201, longitude: 38.921 });
  const event = orderReadyEvent();
  const response = await sendOrderReady(event).expect(200);

  return {
    courier,
    password,
    deliveryId: response.body.deliveryId,
    orderId: event.payload.orderId,
    token: await loginToken(courier.phone, password),
  };
}

describe('Создание доставки по webhook OrderReady', () => {
  it('создаёт доставку и назначает ближайшего свободного курьера', async () => {
    const near = await createCourier({
      name: 'Ближний курьер',
      latitude: 47.2205,
      longitude: 38.9212,
    });
    const far = await createCourier({
      name: 'Дальний курьер',
      latitude: 47.25,
      longitude: 38.99,
    });

    const event = orderReadyEvent();
    const response = await sendOrderReady(event).expect(200);

    expect(response.body).toMatchObject({ created: true, duplicate: false });
    expect(response.body.status).toBe(DeliveryStatus.COURIER_ASSIGNED);

    const delivery = await Delivery.findByPk(response.body.deliveryId);
    expect(delivery.orderId).toBe(event.payload.orderId);
    expect(delivery.courierId).toBe(near.courier.id);
    expect(delivery.courierId).not.toBe(far.courier.id);
    expect(delivery.distanceMeters).toBeGreaterThan(0);
    expect(delivery.courierToPickupMeters).toBeGreaterThan(0);
    expect(delivery.estimatedMinutes).toBeGreaterThanOrEqual(1);
    expect(delivery.routeProvider).toBe('mock');

    const nearCourier = await Courier.findByPk(near.courier.id);
    expect(nearCourier.status).toBe(CourierStatus.BUSY);

    const events = await OutboxEvent.findAll();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      eventType: EventType.COURIER_ASSIGNED,
      status: OutboxStatus.PENDING,
      deliveryId: delivery.id,
    });
  });

  it('не создаёт вторую доставку при повторном eventId', async () => {
    const event = orderReadyEvent();
    const first = await sendOrderReady(event).expect(200);
    const second = await sendOrderReady(event).expect(200);

    expect(second.body).toMatchObject({
      duplicate: true,
      created: false,
      deliveryId: first.body.deliveryId,
    });
    expect(await Delivery.count()).toBe(1);
  });

  it('не создаёт вторую доставку для того же заказа с новым eventId', async () => {
    await createCourier();
    const first = await sendOrderReady(orderReadyEvent()).expect(200);
    const orderId = first.body.orderId;

    const second = await sendOrderReady(orderReadyEvent({ orderId })).expect(200);

    expect(second.body.duplicate).toBe(true);
    expect(second.body.deliveryId).toBe(first.body.deliveryId);
    expect(await Delivery.count()).toBe(1);
  });

  it('оставляет доставку в поиске, если свободных курьеров нет', async () => {
    const event = orderReadyEvent();
    const response = await sendOrderReady(event).expect(200);

    expect(response.body.status).toBe(DeliveryStatus.SEARCHING_COURIER);
    expect(await Courier.count()).toBe(0);
  });

  it('возвращает доставку в списке доступных', async () => {
    const { courier, password } = await createCourier();
    await courier.update({ status: CourierStatus.OFFLINE });

    const event = orderReadyEvent();
    await sendOrderReady(event).expect(200);

    const token = await loginToken(courier.phone, password);
    const list = await request(app)
      .get('/api/v1/deliveries/available')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(list.body.total).toBe(1);
    expect(list.body.items[0].status).toBe(DeliveryStatus.SEARCHING_COURIER);
  });
});

describe('Жизненный цикл доставки', () => {
  it('проходит этапы принятия, получения, начала и завершения', async () => {
    const { deliveryId, courier, token } = await assignedDelivery();

    const accepted = await request(app)
      .post(`/api/v1/deliveries/${deliveryId}/accept`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(accepted.body.status).toBe(DeliveryStatus.COURIER_ASSIGNED);
    expect(accepted.body.acceptedAt).toBeTruthy();

    const pickedUp = await request(app)
      .post(`/api/v1/deliveries/${deliveryId}/pickup`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(pickedUp.body.status).toBe(DeliveryStatus.PICKED_UP);

    const started = await request(app)
      .post(`/api/v1/deliveries/${deliveryId}/start`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(started.body.status).toBe(DeliveryStatus.DELIVERING);

    const completed = await request(app)
      .post(`/api/v1/deliveries/${deliveryId}/complete`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(completed.body.status).toBe(DeliveryStatus.COMPLETED);
    expect(completed.body.completedAt).toBeTruthy();

    const courierAfter = await Courier.findByPk(courier.id);
    expect(courierAfter.status).toBe(CourierStatus.AVAILABLE);

    const events = await OutboxEvent.findAll({ order: [['createdAt', 'ASC']] });
    expect(events.map((event) => event.eventType)).toEqual([
      EventType.COURIER_ASSIGNED,
      EventType.DELIVERY_PICKED_UP,
      EventType.DELIVERY_STARTED,
      EventType.DELIVERY_COMPLETED,
    ]);
  });

  it('не позволяет пропустить этап получения заказа', async () => {
    const { deliveryId, token } = await assignedDelivery();

    const response = await request(app)
      .post(`/api/v1/deliveries/${deliveryId}/start`)
      .set('Authorization', `Bearer ${token}`)
      .expect(409);

    expect(response.body.error.code).toBe('STATUS_TRANSITION_NOT_ALLOWED');
  });

  it('запрещает другому курьеру управлять чужой доставкой', async () => {
    const { deliveryId } = await assignedDelivery();
    const { courier: other, password } = await createCourier();
    const otherToken = await loginToken(other.phone, password);

    const response = await request(app)
      .post(`/api/v1/deliveries/${deliveryId}/pickup`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(403);

    expect(response.body.error.code).toBe('FORBIDDEN');

    const view = await request(app)
      .get(`/api/v1/deliveries/${deliveryId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(403);
    expect(view.body.error.code).toBe('FORBIDDEN');
  });

  it('не позволяет отменить завершённую доставку', async () => {
    const { deliveryId, token } = await assignedDelivery();

    await request(app)
      .post(`/api/v1/deliveries/${deliveryId}/pickup`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    await request(app)
      .post(`/api/v1/deliveries/${deliveryId}/start`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    await request(app)
      .post(`/api/v1/deliveries/${deliveryId}/complete`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const response = await request(app)
      .post(`/api/v1/deliveries/${deliveryId}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Поломка транспорта' })
      .expect(409);

    expect(response.body.error.code).toBe('DELIVERY_ALREADY_FINISHED');
  });

  it('отменяет доставку по инициативе курьера и освобождает его', async () => {
    const { deliveryId, courier, token } = await assignedDelivery();

    const response = await request(app)
      .post(`/api/v1/deliveries/${deliveryId}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Поломка транспорта' })
      .expect(200);

    expect(response.body).toMatchObject({
      status: DeliveryStatus.CANCELLED,
      cancelReason: 'Поломка транспорта',
    });

    const courierAfter = await Courier.findByPk(courier.id);
    expect(courierAfter.status).toBe(CourierStatus.AVAILABLE);

    const events = await OutboxEvent.findAll();
    expect(events.map((event) => event.eventType)).toContain(EventType.DELIVERY_CANCELLED);
  });

  it('возвращает 409 при попытке принять доставку в поиске курьера', async () => {
    const { courier, password } = await createCourier();
    await courier.update({ status: CourierStatus.OFFLINE });
    const event = orderReadyEvent();
    const created = await sendOrderReady(event).expect(200);
    const token = await loginToken(courier.phone, password);

    const response = await request(app)
      .post(`/api/v1/deliveries/${created.body.deliveryId}/accept`)
      .set('Authorization', `Bearer ${token}`)
      .expect(409);

    expect(response.body.error.code).toBe('DELIVERY_NOT_ASSIGNED');
  });
});

describe('Отмена доставки по событию OrderCancelled', () => {
  it('отменяет доставку, освобождает курьера и не дублирует событие', async () => {
    const { deliveryId, orderId, courier } = await assignedDelivery();

    const response = await sendOrderCancelled(orderCancelledEvent(orderId)).expect(200);

    expect(response.body).toMatchObject({
      deliveryId,
      status: DeliveryStatus.CANCELLED,
      cancelled: true,
      duplicate: false,
    });

    const courierAfter = await Courier.findByPk(courier.id);
    expect(courierAfter.status).toBe(CourierStatus.AVAILABLE);

    const events = await OutboxEvent.findAll();
    expect(events.map((event) => event.eventType)).not.toContain(
      EventType.DELIVERY_CANCELLED
    );
  });

  it('подтверждает отмену, если доставка ещё не создана', async () => {
    const { randomUUID } = require('crypto');

    const response = await sendOrderCancelled(
      orderCancelledEvent(randomUUID(), { reason: 'Клиент передумал' })
    ).expect(200);

    expect(response.body).toMatchObject({
      status: 'DELIVERY_NOT_FOUND',
      cancelled: false,
    });
  });

  it('не подтверждает отмену уже завершённой доставки', async () => {
    const { deliveryId, orderId } = await assignedDelivery();
    await Delivery.update(
      { status: DeliveryStatus.COMPLETED },
      { where: { id: deliveryId } }
    );

    const response = await sendOrderCancelled(orderCancelledEvent(orderId)).expect(200);

    expect(response.body).toMatchObject({
      deliveryId,
      status: DeliveryStatus.COMPLETED,
      cancelled: false,
      duplicate: false,
    });
  });

  it('повторный OrderCancelled обрабатывается идемпотентно', async () => {
    const { orderId } = await assignedDelivery();
    const event = orderCancelledEvent(orderId);

    await sendOrderCancelled(event).expect(200);
    const second = await sendOrderCancelled(event).expect(200);

    expect(second.body.duplicate).toBe(true);
  });
});

describe('Служебные методы', () => {
  it('требуют межсервисный токен', async () => {
    await request(app).get('/api/v1/service/outbox').expect(401);

    const response = await request(app)
      .get('/api/v1/service/outbox')
      .set('X-Service-Token', 'wrong-token')
      .expect(403);

    expect(response.body.error.code).toBe('FORBIDDEN');

    await request(app)
      .get('/api/v1/service/outbox')
      .set('X-Service-Token', SERVICE_TOKEN)
      .expect(200);
  });
});

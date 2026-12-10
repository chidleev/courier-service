'use strict';

/** Проверка защиты и Joi-валидации входящих webhook Order Service. */
const request = require('supertest');
const app = require('../src/app');
const { orderReadyEvent, orderCancelledEvent } = require('./helpers/factories');
const { Delivery } = require('../src/db/models');

const SERVICE_TOKEN = process.env.SERVICE_TOKEN;

describe('Защита и валидация webhook-запросов', () => {
  it('требует межсервисный токен', async () => {
    const response = await request(app)
      .post('/api/v1/webhooks/order-ready')
      .send(orderReadyEvent())
      .expect(401);

    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('отклоняет неверный межсервисный токен', async () => {
    const response = await request(app)
      .post('/api/v1/webhooks/order-ready')
      .set('X-Service-Token', 'invalid-token')
      .send(orderReadyEvent())
      .expect(403);

    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('отклоняет событие с неверным eventType', async () => {
    const event = { ...orderReadyEvent(), eventType: 'OrderCancelled' };

    const response = await request(app)
      .post('/api/v1/webhooks/order-ready')
      .set('X-Service-Token', SERVICE_TOKEN)
      .send(event)
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details[0].field).toBe('eventType');
  });

  it('отклоняет событие без обязательных полей payload', async () => {
    const event = orderReadyEvent();
    delete event.payload.deliveryLatitude;

    const response = await request(app)
      .post('/api/v1/webhooks/order-ready')
      .set('X-Service-Token', SERVICE_TOKEN)
      .send(event)
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.map((item) => item.field)).toContain(
      'payload.deliveryLatitude'
    );
    expect(await Delivery.count()).toBe(0);
  });

  it('отклоняет eventId не в формате UUID', async () => {
    const event = { ...orderReadyEvent(), eventId: 'not-a-uuid' };

    const response = await request(app)
      .post('/api/v1/webhooks/order-ready')
      .set('X-Service-Token', SERVICE_TOKEN)
      .send(event)
      .expect(400);

    expect(response.body.error.details[0].field).toBe('eventId');
  });

  it('отклоняет OrderCancelled без orderId', async () => {
    const event = orderCancelledEvent(undefined);
    delete event.payload.orderId;

    const response = await request(app)
      .post('/api/v1/webhooks/order-cancelled')
      .set('X-Service-Token', SERVICE_TOKEN)
      .send(event)
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('принимает корректный OrderCancelled', async () => {
    const event = orderCancelledEvent('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

    const response = await request(app)
      .post('/api/v1/webhooks/order-cancelled')
      .set('X-Service-Token', SERVICE_TOKEN)
      .send(event)
      .expect(200);

    expect(response.body.duplicate).toBe(false);
  });
});

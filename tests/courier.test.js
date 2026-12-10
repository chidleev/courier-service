'use strict';

/** Проверка смены статуса курьера и сохранения координат. */
const request = require('supertest');
const app = require('../src/app');
const { createCourier } = require('./helpers/factories');
const { Courier } = require('../src/db/models');
const { CourierStatus } = require('../src/domain/enums');

async function tokenFor(courier, password) {
  const response = await request(app)
    .post('/api/v1/auth/login')
    .send({ phone: courier.phone, password })
    .expect(200);
  return response.body.token;
}

describe('Статус и местоположение курьера', () => {
  it('переводит курьера из OFFLINE в AVAILABLE и обратно', async () => {
    const { courier, password } = await createCourier({ status: CourierStatus.OFFLINE });
    const token = await tokenFor(courier, password);

    const online = await request(app)
      .patch('/api/v1/couriers/me/status')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'AVAILABLE' })
      .expect(200);
    expect(online.body.status).toBe(CourierStatus.AVAILABLE);

    const offline = await request(app)
      .patch('/api/v1/couriers/me/status')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'OFFLINE' })
      .expect(200);
    expect(offline.body.status).toBe(CourierStatus.OFFLINE);
  });

  it('не позволяет выставить BUSY вручную', async () => {
    const { courier, password } = await createCourier({ status: CourierStatus.AVAILABLE });
    const token = await tokenFor(courier, password);

    const response = await request(app)
      .patch('/api/v1/couriers/me/status')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'BUSY' })
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('не позволяет завершить смену во время доставки', async () => {
    const { courier, password } = await createCourier({ status: CourierStatus.BUSY });
    const token = await tokenFor(courier, password);

    const response = await request(app)
      .patch('/api/v1/couriers/me/status')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'OFFLINE' })
      .expect(409);

    expect(response.body.error.code).toBe('DELIVERY_IN_PROGRESS');
  });

  it('сохраняет координаты и время обновления', async () => {
    const { courier, password } = await createCourier({ latitude: null, longitude: null });
    const token = await tokenFor(courier, password);

    const response = await request(app)
      .put('/api/v1/couriers/me/location')
      .set('Authorization', `Bearer ${token}`)
      .send({ latitude: 47.2311, longitude: 38.9192 })
      .expect(200);

    expect(response.body.location.latitude).toBeCloseTo(47.2311, 5);
    expect(response.body.location.longitude).toBeCloseTo(38.9192, 5);
    expect(response.body.location.updatedAt).toBeTruthy();

    const stored = await Courier.findByPk(courier.id);
    expect(Number(stored.latitude)).toBeCloseTo(47.2311, 5);
  });

  it('отклоняет координаты вне допустимого диапазона', async () => {
    const { courier, password } = await createCourier();
    const token = await tokenFor(courier, password);

    const response = await request(app)
      .put('/api/v1/couriers/me/location')
      .set('Authorization', `Bearer ${token}`)
      .send({ latitude: 120, longitude: 38.9 })
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

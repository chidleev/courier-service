'use strict';

/** Проверка регистрации, входа, выдачи JWT и защиты профиля курьера. */
const request = require('supertest');
const app = require('../src/app');
const { createCourier, DEFAULT_PASSWORD } = require('./helpers/factories');
const { Courier } = require('../src/db/models');

describe('Регистрация и вход курьера', () => {
  it('регистрирует курьера и возвращает JWT', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Пётр Иванов', phone: '+79005550001', password: 'Secret123!' })
      .expect(201);

    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.tokenType).toBe('Bearer');
    expect(response.body.courier).toMatchObject({
      name: 'Пётр Иванов',
      phone: '+79005550001',
      status: 'OFFLINE',
    });
    expect(response.body.courier.passwordHash).toBeUndefined();

    const stored = await Courier.findOne({ where: { phone: '+79005550001' } });
    expect(stored).not.toBeNull();
    expect(stored.passwordHash).not.toBe('Secret123!');
  });

  it('не позволяет зарегистрировать занятый телефон', async () => {
    await createCourier({ phone: '+79005550002' });

    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Другой курьер', phone: '+79005550002', password: 'Secret123!' })
      .expect(409);

    expect(response.body.error.code).toBe('PHONE_ALREADY_REGISTERED');
  });

  it('возвращает 400 при некорректном телефоне', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Пётр', phone: 'abc', password: 'Secret123!' })
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details[0].field).toBe('phone');
  });

  it('выполняет вход с верным паролем', async () => {
    await createCourier({ phone: '+79005550003' });

    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ phone: '+79005550003', password: DEFAULT_PASSWORD })
      .expect(200);

    expect(response.body.token).toEqual(expect.any(String));
  });

  it('отклоняет неверный пароль', async () => {
    await createCourier({ phone: '+79005550004' });

    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ phone: '+79005550004', password: 'wrong-password' })
      .expect(401);

    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('закрывает профиль без токена и открывает с токеном', async () => {
    await request(app).get('/api/v1/couriers/me').expect(401);

    const { courier, password } = await createCourier({ phone: '+79005550005' });
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ phone: courier.phone, password })
      .expect(200);

    const profile = await request(app)
      .get('/api/v1/couriers/me')
      .set('Authorization', `Bearer ${login.body.token}`)
      .expect(200);

    expect(profile.body.id).toBe(courier.id);
    expect(profile.body.status).toBe('AVAILABLE');
  });

  it('отклоняет испорченный токен', async () => {
    const response = await request(app)
      .get('/api/v1/couriers/me')
      .set('Authorization', 'Bearer not-a-jwt')
      .expect(401);

    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });
});

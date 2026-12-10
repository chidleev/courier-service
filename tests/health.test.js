'use strict';

/** Проверка health-check, OpenAPI-спецификации и обработки неизвестных маршрутов. */
const request = require('supertest');
const app = require('../src/app');

describe('Служебные маршруты', () => {
  it('GET /health возвращает состояние сервиса', async () => {
    const response = await request(app).get('/health').expect(200);

    expect(response.body).toMatchObject({
      status: 'ok',
      service: 'courier-service',
      database: 'up',
    });
    expect(response.body.version).toBeDefined();
  });

  it('GET / возвращает ссылки на документацию и health', async () => {
    const response = await request(app).get('/').expect(200);

    expect(response.body.service).toBe('courier-service');
    expect(response.body.documentation).toMatch(/\/api-docs$/);
  });

  it('GET /api-docs.json отдаёт OpenAPI-спецификацию', async () => {
    const response = await request(app).get('/api-docs.json').expect(200);

    expect(response.body.openapi).toBe('3.0.3');
    expect(Object.keys(response.body.paths)).toEqual(
      expect.arrayContaining(['/api/v1/deliveries/available', '/api/v1/webhooks/order-ready'])
    );
  });

  it('неизвестный маршрут возвращает 404 в едином формате', async () => {
    const response = await request(app).get('/api/v1/unknown').expect(404);

    expect(response.body.error).toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(response.body.error.requestId).toBeDefined();
  });
});

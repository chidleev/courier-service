'use strict';

/** Обёртки Supertest для входа курьера и отправки webhook Order Service. */
const request = require('supertest');
const app = require('../../src/app');

const SERVICE_TOKEN = process.env.SERVICE_TOKEN;

async function loginToken(phone, password) {
  const response = await request(app)
    .post('/api/v1/auth/login')
    .send({ phone, password })
    .expect(200);
  return response.body.token;
}

function sendOrderReady(event) {
  return request(app)
    .post('/api/v1/webhooks/order-ready')
    .set('X-Service-Token', SERVICE_TOKEN)
    .send(event);
}

function sendOrderCancelled(event) {
  return request(app)
    .post('/api/v1/webhooks/order-cancelled')
    .set('X-Service-Token', SERVICE_TOKEN)
    .send(event);
}

module.exports = { loginToken, sendOrderReady, sendOrderCancelled, SERVICE_TOKEN };

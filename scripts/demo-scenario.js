'use strict';

/**
 * Сквозной сценарий проверки: Order Service → Courier Service → курьер → webhook.
 * Использование: node scripts/demo-scenario.js
 * Требует запущенных приложения и тестового стенда Order Service.
 */
require('dotenv').config();

const axios = require('axios');

const COURIER = process.env.COURIER_BASE_URL || 'http://localhost:3000';
const ORDER = process.env.ORDER_SERVICE_BASE_URL || 'http://localhost:4000';
const SERVICE_TOKEN = process.env.SERVICE_TOKEN || 'dev-service-token-change-me';
const COURIER_PHONE = process.env.DEMO_COURIER_PHONE || '+79001000001';
const COURIER_PASSWORD = process.env.DEMO_COURIER_PASSWORD || 'Courier123!';

const courierApi = axios.create({ baseURL: `${COURIER}/api/v1`, timeout: 15000 });
let token = null;

courierApi.interceptors.request.use((config) => {
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Ожидает, пока планировщик отправит события и стенд Order Service их получит. */
async function waitFor(probe, { timeoutMs = 15000, intervalMs = 500 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    // eslint-disable-next-line no-await-in-loop
    const result = await probe();
    if (result) return result;
    // eslint-disable-next-line no-await-in-loop
    await sleep(intervalMs);
  }
  return null;
}


function step(title, data) {
  console.log(`\n=== ${title} ===`);
  if (data !== undefined) console.log(JSON.stringify(data, null, 2));
}

async function main() {
  const passwordHashCheck = await courierApi.post('/auth/login', {
    phone: COURIER_PHONE,
    password: COURIER_PASSWORD,
  });
  token = passwordHashCheck.data.token;
  step('Вход курьера', {
    courier: passwordHashCheck.data.courier,
    token: `${token.slice(0, 24)}…`,
  });

  await courierApi.patch('/couriers/me/status', { status: 'AVAILABLE' });
  await courierApi.put('/couriers/me/location', { latitude: 47.2205, longitude: 38.9212 });
  step('Курьер вышел на смену и передал координаты');

  const orderId = require('crypto').randomUUID();
  const event = {
    eventId: require('crypto').randomUUID(),
    eventType: 'OrderReady',
    occurredAt: new Date().toISOString(),
    payload: {
      orderId,
      pickupAddress: 'ул. Петровская, 99',
      pickupLatitude: 47.2201,
      pickupLongitude: 38.921,
      deliveryAddress: 'ул. Дзержинского, 165',
      deliveryLatitude: 47.2043,
      deliveryLongitude: 38.9321,
    },
  };

  const created = await axios.post(`${COURIER}/api/v1/webhooks/order-ready`, event, {
    headers: { 'X-Service-Token': SERVICE_TOKEN },
  });
  step('Order Service отправил OrderReady', created.data);

  const deliveryId = created.data.deliveryId;
  if (!deliveryId) {
    console.log('\nДоставка не создана. Проверьте межсервисный токен.');
    return;
  }

  const accepted = await courierApi.post(`/deliveries/${deliveryId}/accept`);
  step('Курьер принял доставку', {
    status: accepted.data.status,
    estimatedMinutes: accepted.data.estimatedMinutes,
    courier: accepted.data.courier,
  });

  for (const [path, title] of [
    ['pickup', 'Курьер получил заказ в ресторане'],
    ['start', 'Курьер начал доставку'],
    ['complete', 'Курьер завершил доставку'],
  ]) {
    // eslint-disable-next-line no-await-in-loop
    const response = await courierApi.post(`/deliveries/${deliveryId}/${path}`);
    step(title, { status: response.data.status });
  }

  const profile = await courierApi.get('/couriers/me');
  step('Статус курьера после завершения', { status: profile.data.status });

  const outbox = await waitFor(async () => {
    const response = await axios.get(`${COURIER}/api/v1/service/outbox`, {
      headers: { 'X-Service-Token': SERVICE_TOKEN },
    });
    const pending = response.data.items.some((item) => item.status !== 'SENT');
    return pending ? null : response.data.items;
  });

  step(
    'Журнал исходящих событий',
    (outbox || []).map((item) => ({
      eventType: item.eventType,
      status: item.status,
      attempts: item.attempts,
    }))
  );

  const events = await waitFor(async () => {
    const response = await axios.get(`${ORDER}/api/events`);
    return response.data.items.length >= 4 ? response.data.items : null;
  });

  step(
    'События, полученные тестовым стендом Order Service',
    (events || []).map((item) => ({
      eventType: item.eventType,
      deliveryId: item.payload.deliveryId,
      estimatedMinutes: item.payload.estimatedMinutes,
      reason: item.payload.reason,
    }))
  );

  step('Сценарий завершён', { orderId, deliveryId });
}

main().catch((error) => {
  console.error('Ошибка сценария:', error.response ? error.response.data : error.message);
  process.exit(1);
});

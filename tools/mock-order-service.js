'use strict';

/**
 * Тестовый стенд «Order Service» для проверки интеграции с Courier Service.
 *
 * Запуск:  npm run mock:order
 * Адрес:   http://localhost:4000
 *
 * Стенд умеет:
 *  - отправлять webhook OrderReady и OrderCancelled в Courier Service;
 *  - принимать webhook-события Courier Service и показывать их журнал;
 *  - выполнять действия курьера (вход, статус, координаты, этапы доставки),
 *    чтобы пройти полный сценарий без Postman.
 *
 * Это вспомогательный инструмент, а не часть микросервиса.
 */
require('dotenv').config();

const express = require('express');
const axios = require('axios');

const PORT = Number.parseInt(process.env.MOCK_ORDER_PORT || '4000', 10);
const COURIER_BASE_URL = process.env.COURIER_BASE_URL || 'http://localhost:3000';
const SERVICE_TOKEN = process.env.SERVICE_TOKEN || 'dev-service-token-change-me';

const app = express();
app.use(express.json({ limit: '200kb' }));

/** Журнал входящих событий хранится в памяти: этого достаточно для стенда. */
const receivedEvents = [];

/** Приёмник обратных событий Courier Service: токен, журнал в памяти, ответ 200. */
function receiveCourierEvent(req, res) {
  const token = req.headers['x-service-token'];
  if (token !== SERVICE_TOKEN) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Неверный межсервисный токен' } });
  }

  const event = req.body || {};
  receivedEvents.unshift({
    receivedAt: new Date().toISOString(),
    eventId: event.eventId,
    eventType: event.eventType,
    occurredAt: event.occurredAt,
    payload: event.payload,
  });
  if (receivedEvents.length > 100) receivedEvents.pop();

  console.log(`[mock-order] получено событие ${event.eventType} (${event.eventId})`);
  res.status(200).json({ received: true, eventId: event.eventId });
}

app.post('/api/webhooks/courier', receiveCourierEvent);
app.post('/webhooks/courier', receiveCourierEvent);

app.get('/api/events', (req, res) => {
  res.json({ items: receivedEvents, total: receivedEvents.length });
});

app.post('/api/events/clear', (req, res) => {
  receivedEvents.length = 0;
  res.json({ cleared: true });
});

app.get('/api/config', (req, res) => {
  res.json({ courierBaseUrl: COURIER_BASE_URL });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/', (req, res) => {
  res.type('html').send(HTML);
});

const HTML = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>Тестовый стенд Order Service – Courier Service</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  :root {
    --bg: #f4f6fb; --card: #ffffff; --line: #dfe4ee; --text: #1c2434; --muted: #667085;
    --accent: #2554c7; --accent-soft: #e8eefc; --ok: #157f3d; --warn: #a15c00; --err: #b42318;
    --mono: "Cascadia Mono", "Consolas", monospace;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text);
         font: 14px/1.45 "Segoe UI", system-ui, sans-serif; }
  header { background: #14213d; color: #fff; padding: 14px 22px; display: flex;
           align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
  header h1 { font-size: 18px; margin: 0; font-weight: 600; }
  header .sub { color: #b9c4de; font-size: 12px; }
  .badge { background: #26375f; padding: 4px 10px; border-radius: 999px; font-size: 12px; }
  main { padding: 18px; display: grid; gap: 16px;
         grid-template-columns: minmax(320px, 1fr) minmax(360px, 1.15fr) minmax(320px, .95fr); }
  @media (max-width: 1200px) { main { grid-template-columns: 1fr; } }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 12px;
          padding: 16px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
  .card h2 { font-size: 15px; margin: 0 0 4px; }
  .card .hint { color: var(--muted); font-size: 12px; margin-bottom: 12px; }
  label { display: block; font-size: 12px; color: var(--muted); margin: 8px 0 4px; }
  input, textarea, select { width: 100%; padding: 8px 9px; border: 1px solid var(--line);
          border-radius: 8px; font: inherit; background: #fbfcff; color: var(--text); }
  input:focus, textarea:focus { outline: 2px solid var(--accent-soft); border-color: var(--accent); }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
  button { border: 1px solid var(--accent); background: var(--accent); color: #fff;
           padding: 8px 12px; border-radius: 8px; cursor: pointer; font: inherit; }
  button:hover { filter: brightness(1.06); }
  button.ghost { background: #fff; color: var(--accent); }
  button.danger { background: #fff; color: var(--err); border-color: #f1b7b1; }
  button:disabled { opacity: .5; cursor: default; }
  pre { background: #0f172a; color: #d7e2ff; border-radius: 10px; padding: 12px;
        overflow: auto; font: 12px/1.5 var(--mono); min-height: 96px; max-height: 300px;
        margin: 10px 0 0; white-space: pre-wrap; word-break: break-word; }
  .events { display: flex; flex-direction: column; gap: 8px; max-height: 640px; overflow: auto; }
  .event { border: 1px solid var(--line); border-left: 4px solid var(--accent);
           border-radius: 8px; padding: 9px 11px; background: #fbfcff; }
  .event .top { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
  .event .type { font-weight: 600; font-size: 13px; }
  .event .time { color: var(--muted); font-size: 11px; }
  .event .p { color: #344054; font-size: 12px; font-family: var(--mono);
              margin-top: 4px; white-space: pre-wrap; word-break: break-all; }
  .empty { color: var(--muted); font-size: 13px; padding: 18px 4px; text-align: center; }
  .kv { display: flex; gap: 8px; font-size: 12px; color: var(--muted); margin-top: 8px; }
  .kv b { color: var(--text); font-weight: 600; }
  .status { font-family: var(--mono); font-size: 12px; }
  .steps { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
  .step { font-size: 11px; padding: 3px 8px; border-radius: 999px; background: #eef2f9; color: #475467; }
  .step.done { background: #e7f6ec; color: var(--ok); }
  .step.fail { background: #fdecea; color: var(--err); }
  .divider { height: 1px; background: var(--line); margin: 14px 0; }
  .token { font-family: var(--mono); font-size: 11px; color: var(--muted);
           word-break: break-all; margin-top: 8px; }
</style>
</head>
<body>
<header>
  <div>
    <h1>Тестовый стенд Order Service</h1>
    <div class="sub">Проверка интеграции с микросервисом Courier Service</div>
  </div>
  <div class="badge" id="serviceBadge">Courier Service: проверка…</div>
</header>

<main>
  <section class="card">
    <h2>1. Заказ готов</h2>
    <div class="hint">Событие OrderReady создаёт доставку и запускает подбор курьера.</div>

    <label for="orderId">Идентификатор заказа</label>
    <input id="orderId" readonly>

    <div class="grid2">
      <div><label for="pickupAddress">Адрес ресторана</label>
        <input id="pickupAddress" value="ул. Петровская, 99"></div>
      <div><label for="deliveryAddress">Адрес клиента</label>
        <input id="deliveryAddress" value="ул. Дзержинского, 165"></div>
      <div><label for="pickupLat">Широта ресторана</label>
        <input id="pickupLat" value="47.2201"></div>
      <div><label for="pickupLon">Долгота ресторана</label>
        <input id="pickupLon" value="38.9210"></div>
      <div><label for="deliveryLat">Широта клиента</label>
        <input id="deliveryLat" value="47.2043"></div>
      <div><label for="deliveryLon">Долгота клиента</label>
        <input id="deliveryLon" value="38.9321"></div>
    </div>

    <div class="row">
      <button id="btnReady">Отправить OrderReady</button>
      <button class="ghost" id="btnNewOrder">Новый заказ</button>
    </div>

    <div class="divider"></div>

    <h2>2. Отмена заказа</h2>
    <div class="hint">Событие OrderCancelled отменяет доставку и освобождает курьера.</div>
    <label for="cancelReason">Причина отмены</label>
    <input id="cancelReason" value="Клиент отменил заказ">
    <div class="row">
      <button class="danger" id="btnCancelled">Отправить OrderCancelled</button>
    </div>

    <pre id="orderLog">Ответ Courier Service появится здесь.</pre>
  </section>

  <section class="card">
    <h2>3. Действия курьера</h2>
    <div class="hint">Вход курьера и этапы выполнения доставки. Демонстрационные курьеры создаются сидом.</div>

    <div class="grid2">
      <div><label for="phone">Телефон</label>
        <input id="phone" value="+79001000001"></div>
      <div><label for="password">Пароль</label>
        <input id="password" type="password" value="Courier123!"></div>
    </div>

    <div class="row">
      <button id="btnLogin">Войти</button>
      <button class="ghost" id="btnOnline">Выйти на смену</button>
      <button class="ghost" id="btnLocation">Обновить координаты</button>
      <button class="ghost" id="btnScenario">Полный сценарий</button>
    </div>

    <div class="kv">Текущая доставка: <b class="status" id="currentStatus">нет данных</b></div>
    <div class="token" id="tokenInfo"></div>

    <div class="steps" id="steps"></div>

    <div class="row">
      <button id="btnAccent" disabled>Принять доставку</button>
      <button id="btnPickup" disabled>Заказ получен</button>
      <button id="btnStart" disabled>Начать доставку</button>
      <button id="btnComplete" disabled>Завершить</button>
      <button class="danger" id="btnCancel" disabled>Отменить</button>
    </div>

    <pre id="courierLog">Ответ Courier Service появится здесь.</pre>
  </section>

  <section class="card">
    <h2>4. Журнал webhook-событий</h2>
    <div class="hint">События, которые Courier Service отправил в Order Service.</div>
    <div class="row" style="margin-top:0; margin-bottom:10px;">
      <button class="ghost" id="btnRefresh">Обновить</button>
      <button class="ghost" id="btnClearEvents">Очистить</button>
    </div>
    <div class="events" id="events"><div class="empty">Событий пока нет</div></div>
  </section>
</main>

<script>
const COURIER = location.protocol + '//' + location.hostname + ':3000';
const SERVICE_TOKEN = ${JSON.stringify(SERVICE_TOKEN)};
const state = { token: null, deliveryId: null, courier: null };

const $ = (id) => document.getElementById(id);
const uuid = () => crypto.randomUUID();

function log(target, title, data) {
  $(target).textContent = '[' + new Date().toLocaleTimeString() + '] ' + title + '\\n' +
    JSON.stringify(data, null, 2);
}

async function call(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = 'Bearer ' + state.token;
  const response = await fetch(COURIER + path, { ...options, headers });
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!response.ok) {
    const error = new Error('HTTP ' + response.status);
    error.status = response.status;
    error.body = body;
    throw error;
  }
  return { status: response.status, body };
}

function orderIdValue() { return $('orderId').value; }
function numberValue(id) { return Number($(id).value); }

function orderReadyEvent() {
  return {
    eventId: uuid(),
    eventType: 'OrderReady',
    occurredAt: new Date().toISOString(),
    payload: {
      orderId: orderIdValue(),
      pickupAddress: $('pickupAddress').value,
      pickupLatitude: numberValue('pickupLat'),
      pickupLongitude: numberValue('pickupLon'),
      deliveryAddress: $('deliveryAddress').value,
      deliveryLatitude: numberValue('deliveryLat'),
      deliveryLongitude: numberValue('deliveryLon')
    }
  };
}

function orderCancelledEvent() {
  return {
    eventId: uuid(),
    eventType: 'OrderCancelled',
    occurredAt: new Date().toISOString(),
    payload: {
      orderId: orderIdValue(),
      reason: $('cancelReason').value,
      cancelledAt: new Date().toISOString()
    }
  };
}

async function sendOrderReady() {
  try {
    const result = await call('/api/v1/webhooks/order-ready', {
      method: 'POST',
      headers: { 'X-Service-Token': SERVICE_TOKEN },
      body: JSON.stringify(orderReadyEvent())
    });
    state.deliveryId = result.body.deliveryId;
    log('orderLog', '200 OK · OrderReady → Courier Service', result.body);
    renderSteps(result.body.status);
    await refreshCurrent();
    await refreshEvents();
  } catch (error) {
    log('orderLog', 'Ошибка ' + error.status, error.body || error.message);
  }
}

async function sendOrderCancelled() {
  try {
    const result = await call('/api/v1/webhooks/order-cancelled', {
      method: 'POST',
      headers: { 'X-Service-Token': SERVICE_TOKEN },
      body: JSON.stringify(orderCancelledEvent())
    });
    log('orderLog', '200 OK · OrderCancelled → Courier Service', result.body);
    renderSteps(result.body.status);
    await refreshCurrent();
    await refreshEvents();
  } catch (error) {
    log('orderLog', 'Ошибка ' + error.status, error.body || error.message);
  }
}

async function login() {
  try {
    const result = await call('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone: $('phone').value, password: $('password').value })
    });
    state.token = result.body.token;
    state.courier = result.body.courier;
    renderToken();
    log('courierLog', '200 OK · вход курьера', { courier: result.body.courier });
    await refreshCurrent();
    return true;
  } catch (error) {
    log('courierLog', 'Ошибка входа ' + error.status, error.body || error.message);
    return false;
  }
}

function renderToken() {
  if (!state.token || !state.courier) return;
  $('tokenInfo').textContent = 'JWT: ' + state.token.slice(0, 28) + '… · курьер ' +
    state.courier.name + ' (' + state.courier.status + ')';
}

async function refreshProfile() {
  if (!state.token) return;
  try {
    const result = await call('/api/v1/couriers/me');
    state.courier = result.body;
    renderToken();
  } catch {
    /* профиль обновится при следующем действии */
  }
}

async function ensureLogin() {
  if (!state.token) return login();
  return true;
}

async function setOnline() {
  if (!(await ensureLogin())) return;
  try {
    const result = await call('/api/v1/couriers/me/status', {
      method: 'PATCH', body: JSON.stringify({ status: 'AVAILABLE' })
    });
    state.courier = result.body;
    log('courierLog', '200 OK · курьер вышел на смену', result.body);
  } catch (error) {
    log('courierLog', 'Ошибка ' + error.status, error.body || error.message);
  }
}

async function updateLocation() {
  if (!(await ensureLogin())) return;
  try {
    const result = await call('/api/v1/couriers/me/location', {
      method: 'PUT',
      body: JSON.stringify({ latitude: 47.2205, longitude: 38.9212 })
    });
    log('courierLog', '200 OK · координаты обновлены', result.body);
  } catch (error) {
    log('courierLog', 'Ошибка ' + error.status, error.body || error.message);
  }
}

async function refreshCurrent() {
  if (!state.token) return;
  try {
    const result = await call('/api/v1/deliveries/current');
    if (result.status === 204 || !result.body) {
      $('currentStatus').textContent = 'активной доставки нет';
      renderSteps(null);
      setActionButtons(false);
      return;
    }
    state.deliveryId = result.body.id;
    $('currentStatus').textContent = result.body.status + ' · ' + result.body.id.slice(0, 8) + '…';
    renderSteps(result.body.status);
    setActionButtons(true, result.body.status);
  } catch (error) {
    $('currentStatus').textContent = 'ошибка: ' + error.status;
  }
}

const FLOW = ['COURIER_ASSIGNED', 'PICKED_UP', 'DELIVERING', 'COMPLETED'];
const TITLES = {
  SEARCHING_COURIER: 'Поиск курьера',
  COURIER_ASSIGNED: 'Курьер назначен',
  PICKED_UP: 'Заказ получен',
  DELIVERING: 'Доставляется',
  COMPLETED: 'Завершена',
  CANCELLED: 'Отменена'
};

function renderSteps(status) {
  const container = $('steps');
  container.innerHTML = '';
  for (const step of FLOW) {
    const el = document.createElement('span');
    el.className = 'step';
    el.textContent = TITLES[step];
    if (status === 'CANCELLED') el.className = 'step fail';
    else if (status && FLOW.indexOf(status) >= FLOW.indexOf(step)) el.className = 'step done';
    container.appendChild(el);
  }
  if (status === 'SEARCHING_COURIER') {
    const el = document.createElement('span');
    el.className = 'step';
    el.textContent = 'Поиск курьера';
    container.prepend(el);
  }
}

function setActionButtons(enabled, status) {
  $('btnAccent').disabled = !enabled || status !== 'COURIER_ASSIGNED';
  $('btnPickup').disabled = !enabled || status !== 'COURIER_ASSIGNED';
  $('btnStart').disabled = !enabled || status !== 'PICKED_UP';
  $('btnComplete').disabled = !enabled || status !== 'DELIVERING';
  $('btnCancel').disabled = !enabled;
}

async function action(path, title, body) {
  if (!(await ensureLogin())) return;
  const id = state.deliveryId;
  if (!id) { log('courierLog', 'Нет активной доставки', {}); return; }
  try {
    const result = await call('/api/v1/deliveries/' + id + path, {
      method: 'POST', body: body ? JSON.stringify(body) : undefined
    });
    log('courierLog', '200 OK · ' + title, result.body);
    renderSteps(result.body.status);
    await refreshCurrent();
    await refreshProfile();
    await refreshEvents();
  } catch (error) {
    log('courierLog', 'Ошибка ' + error.status + ' · ' + title, error.body || error.message);
  }
}

async function refreshEvents() {
  try {
    const response = await fetch(location.origin + '/api/events');
    const data = await response.json();

    if (!data.items.length) {
      $('events').innerHTML = '<div class="empty">Событий пока нет</div>';
      return;
    }

    $('events').innerHTML = data.items.map((event) => {
      const payload = event.payload || {};
      const summary = [
        payload.orderId ? 'orderId: ' + payload.orderId : '',
        payload.deliveryId ? 'deliveryId: ' + payload.deliveryId : '',
        payload.courierId ? 'courierId: ' + payload.courierId : '',
        payload.estimatedMinutes ? 'estimatedMinutes: ' + payload.estimatedMinutes : '',
        payload.reason ? 'reason: ' + payload.reason : ''
      ].filter(Boolean).join('\\n');
      return '<div class="event">' +
        '<div class="top"><span class="type">' + event.eventType + '</span>' +
        '<span class="time">' + new Date(event.receivedAt).toLocaleTimeString() + '</span></div>' +
        '<div class="p">' + summary + '</div></div>';
    }).join('');
  } catch (error) {
    $('events').innerHTML = '<div class="empty">Стенд недоступен</div>';
  }
}

async function checkService() {
  try {
    const response = await fetch(COURIER + '/health');
    const data = await response.json();
    $('serviceBadge').textContent = 'Courier Service: ' + data.status + ' · БД ' + data.database;
  } catch {
    $('serviceBadge').textContent = 'Courier Service недоступен';
  }
}

async function runScenario() {
  $('orderId').value = uuid();
  await sendOrderReady();
  await login();
  await action('/accept', 'доставка принята');
  await action('/pickup', 'заказ получен в ресторане');
  await action('/start', 'начало доставки');
  await action('/complete', 'доставка завершена');
  await refreshEvents();
}

$('orderId').value = uuid();
$('btnNewOrder').onclick = () => { $('orderId').value = uuid(); };
$('btnReady').onclick = sendOrderReady;
$('btnCancelled').onclick = sendOrderCancelled;
$('btnLogin').onclick = login;
$('btnOnline').onclick = setOnline;
$('btnLocation').onclick = updateLocation;
$('btnAccent').onclick = () => action('/accept', 'доставка принята');
$('btnPickup').onclick = () => action('/pickup', 'заказ получен');
$('btnStart').onclick = () => action('/start', 'начало доставки');
$('btnComplete').onclick = () => action('/complete', 'доставка завершена');
$('btnCancel').onclick = () => action('/cancel', 'доставка отменена', { reason: 'Поломка транспорта' });
$('btnRefresh').onclick = refreshEvents;
$('btnScenario').onclick = runScenario;
$('btnClearEvents').onclick = async () => {
  await fetch(location.origin + '/api/events/clear', { method: 'POST' });
  refreshEvents();
};

checkService();
refreshEvents();
setInterval(() => { refreshEvents(); checkService(); }, 3000);
</script>
</body>
</html>
`;

app.listen(PORT, () => {
  console.log(`[mock-order] �������� �����: http://localhost:${PORT}`);
  console.log(`[mock-order] Courier Service: ${COURIER_BASE_URL}`);
});

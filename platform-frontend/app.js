(() => {
  const cfg = window.PLATFORM_CONFIG;
  const $ = (id) => document.getElementById(id);

  const state = {
    token: null,
    courier: null,
    order: null,
    delivery: null,
    events: [],
    busy: false,
  };

  const ACTION_LABELS = {
    '/accept': 'Доставка принята',
    '/pickup': 'Заказ получен в ресторане',
    '/start': 'Доставка начата',
    '/complete': 'Доставка завершена',
  };

  const STATUS_LABELS = {
    SEARCHING_COURIER: 'Поиск курьера',
    COURIER_ASSIGNED: 'Курьер назначен',
    PICKED_UP: 'Заказ получен',
    DELIVERING: 'В пути',
    COMPLETED: 'Завершена',
    CANCELLED: 'Отменена',
  };

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function showMessage(target, text, type = '') {
    target.textContent = text;
    target.className = `message ${type}`.trim();
  }

  function setBadge(el, ok, text) {
    el.textContent = text;
    el.className = `badge ${ok ? 'ok' : 'fail'}`;
  }

  function formatError(error) {
    const details = error.body?.error?.details;
    if (Array.isArray(details) && details.length) {
      return details.map((item) => item.message || item.field).join('; ');
    }
    return error.body?.error?.message || error.message || 'Неизвестная ошибка';
  }

  async function fetchJson(base, path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(base + path, {
        ...options,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
      });
      const text = await response.text();
      let body = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        body = text;
      }
      if (!response.ok) {
        const error = new Error(body?.error?.message || `HTTP ${response.status}`);
        error.status = response.status;
        error.body = body;
        throw error;
      }
      return { status: response.status, body };
    } catch (error) {
      if (error.name === 'AbortError') {
        const timeout = new Error('Сервис не ответил за 8 секунд');
        timeout.status = 0;
        throw timeout;
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function checkHealth() {
    try {
      const { body } = await fetchJson(cfg.courierApi, '/health');
      const ok = body.status === 'ok' && body.database === 'up';
      setBadge($('courierBadge'), ok, `Courier API: ${ok ? 'ok' : 'ошибка'}`);
    } catch {
      setBadge($('courierBadge'), false, 'Courier API: недоступен');
    }

    try {
      const { body } = await fetchJson(cfg.orderApi, '/health');
      const ok = body.status === 'ok' && body.courier === 'up';
      setBadge($('orderBadge'), ok, `Order API: ${ok ? 'ok' : 'ошибка'}`);
    } catch {
      setBadge($('orderBadge'), false, 'Order API: недоступен');
    }
  }

  function orderPayload() {
    return {
      pickupAddress: $('pickupAddress').value.trim(),
      pickupLatitude: Number($('pickupLatitude').value),
      pickupLongitude: Number($('pickupLongitude').value),
      deliveryAddress: $('deliveryAddress').value.trim(),
      deliveryLatitude: Number($('deliveryLatitude').value),
      deliveryLongitude: Number($('deliveryLongitude').value),
    };
  }

  function renderOrder() {
    const info = $('orderInfo');
    if (!state.order) {
      info.hidden = true;
      return;
    }
    info.hidden = false;
    $('orderId').textContent = state.order.orderId;
    $('deliveryId').textContent = state.order.deliveryId || '–';
    $('orderStatus').textContent = STATUS_LABELS[state.order.status] || state.order.status;
  }

  function renderCourier() {
    const info = $('courierInfo');
    if (!state.courier) {
      info.textContent = 'Курьер не авторизован';
      info.className = 'courier-info';
      return;
    }
    info.textContent = `${state.courier.name} · ${state.courier.phone} · ${state.courier.status}`;
    info.className = 'courier-info ok';
  }

  function renderDelivery() {
    const delivery = state.delivery;
    const pill = $('deliveryPill');
    const steps = Array.from(document.querySelectorAll('.step'));

    if (!delivery) {
      pill.textContent = 'нет доставки';
      pill.className = 'pill';
      steps.forEach((step) => (step.className = 'step'));
      document.querySelectorAll('[data-action]').forEach((button) => (button.disabled = true));
      return;
    }

    const status = delivery.status;
    pill.textContent = STATUS_LABELS[status] || status;
    pill.className = `pill ${status === 'CANCELLED' ? 'fail' : status === 'COMPLETED' ? 'ok' : ''}`.trim();

    const indexes = {
      COURIER_ASSIGNED: 0,
      PICKED_UP: 1,
      DELIVERING: 2,
      COMPLETED: 3,
    };
    const current = indexes[status];
    steps.forEach((step, index) => {
      if (status === 'CANCELLED') {
        step.className = 'step fail';
      } else if (current !== undefined && index < current) {
        step.className = 'step done';
      } else if (current !== undefined && index === current) {
        step.className = 'step active';
      } else {
        step.className = 'step';
      }
    });

    const actions = document.querySelectorAll('[data-action]');
    actions.forEach((button) => {
      const action = button.dataset.action;
      button.disabled = !(
        (status === 'COURIER_ASSIGNED' && (action === '/accept' || action === '/pickup')) ||
        (status === 'PICKED_UP' && action === '/start') ||
        (status === 'DELIVERING' && action === '/complete')
      );
    });
  }

  function renderEvents() {
    const container = $('events');
    const count = $('eventsCount');
    count.textContent = String(state.events.length);
    container.innerHTML = '';

    if (!state.events.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'Событий пока нет';
      container.appendChild(empty);
      return;
    }

    for (const event of state.events) {
      const card = document.createElement('article');
      card.className = 'event';
      const header = document.createElement('div');
      header.className = 'top-line';
      const type = document.createElement('span');
      type.className = 'type';
      type.textContent = event.eventType || 'Событие';
      const time = document.createElement('span');
      time.className = 'time';
      time.textContent = new Date(event.receivedAt).toLocaleTimeString();
      header.append(type, time);

      const payload = document.createElement('div');
      payload.className = 'payload';
      const data = event.payload || {};
      payload.textContent = [
        data.orderId ? `orderId: ${data.orderId}` : '',
        data.deliveryId ? `deliveryId: ${data.deliveryId}` : '',
        data.courierId ? `courierId: ${data.courierId}` : '',
        data.estimatedMinutes ? `ETA: ${data.estimatedMinutes} мин` : '',
        data.reason ? `reason: ${data.reason}` : '',
      ].filter(Boolean).join('\n');

      card.append(header, payload);
      container.appendChild(card);
    }
  }

  async function refreshCurrent() {
    if (!state.token) return null;
    const previous = state.delivery;
    const result = await fetchJson(cfg.courierApi, '/api/v1/deliveries/current', {
      headers: { Authorization: `Bearer ${state.token}` },
    });
    if (result.status === 204) {
      const terminal = previous && ['COMPLETED', 'CANCELLED'].includes(previous.status);
      state.delivery = terminal ? previous : null;
    } else {
      state.delivery = result.body;
    }
    renderDelivery();
    return state.delivery;
  }

  async function refreshEvents() {
    try {
      const { body } = await fetchJson(cfg.orderApi, '/api/events');
      state.events = body.items || [];
      const map = {
        CourierAssigned: 'COURIER_ASSIGNED',
        DeliveryPickedUp: 'PICKED_UP',
        DeliveryStarted: 'DELIVERING',
        DeliveryCompleted: 'COMPLETED',
        DeliveryCancelled: 'CANCELLED',
      };
      if (state.order) {
        const latest = state.events.find(
          (event) => event.payload?.orderId === state.order.orderId && map[event.eventType]
        );
        if (latest) state.order.status = map[latest.eventType];
        renderOrder();
      }
      renderEvents();
    } catch {
      state.events = [];
      renderEvents();
      $('events').innerHTML = '<div class="empty">Order API недоступен</div>';
    }
  }

  async function login() {
    try {
      const { body } = await fetchJson(cfg.courierApi, '/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          phone: $('phone').value.trim(),
          password: $('password').value,
        }),
      });
      state.token = body.token;
      state.courier = body.courier;
      renderCourier();
      showMessage($('courierMessage'), 'Вход выполнен', 'ok');
      if (state.courier.status === 'OFFLINE') {
        await setAvailable();
      }
      await refreshCurrent();
      return true;
    } catch (error) {
      showMessage($('courierMessage'), `Ошибка входа: ${formatError(error)}`, 'err');
      return false;
    }
  }

  async function setAvailable() {
    if (!state.token) return;
    try {
      const { body } = await fetchJson(cfg.courierApi, '/api/v1/couriers/me/status', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${state.token}` },
        body: JSON.stringify({ status: 'AVAILABLE' }),
      });
      state.courier = body;
      renderCourier();
      showMessage($('courierMessage'), 'Курьер вышел на смену', 'ok');
    } catch (error) {
      showMessage($('courierMessage'), `Не удалось выйти на смену: ${formatError(error)}`, 'err');
    }
  }

  async function updateLocation() {
    if (!state.token) return;
    try {
      await fetchJson(cfg.courierApi, '/api/v1/couriers/me/location', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${state.token}` },
        body: JSON.stringify({
          latitude: Number($('pickupLatitude').value),
          longitude: Number($('pickupLongitude').value),
        }),
      });
    } catch {
      /* координаты не критичны для сценария */
    }
  }

  async function createOrder() {
    showMessage($('orderMessage'), 'Создаём заказ…', 'warn');
    try {
      const { body } = await fetchJson(cfg.orderApi, '/api/orders', {
        method: 'POST',
        body: JSON.stringify(orderPayload()),
      });
      state.order = body.order;
      renderOrder();
      showMessage(
        $('orderMessage'),
        `Заказ создан. Доставка ${body.courier.deliveryId}. Статус: ${STATUS_LABELS[body.courier.status] || body.courier.status}`,
        'ok'
      );
      if (!state.token) await login();
      await refreshCurrent();
      await refreshEvents();
      return body;
    } catch (error) {
      showMessage($('orderMessage'), `Ошибка создания заказа: ${formatError(error)}`, 'err');
      throw error;
    }
  }

  async function performAction(path, label) {
    if (!state.delivery) {
      showMessage($('courierMessage'), 'Нет активной доставки', 'err');
      return;
    }
    try {
      const { body } = await fetchJson(
        cfg.courierApi,
        `/api/v1/deliveries/${state.delivery.id}${path}`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${state.token}` },
          body: path === '/cancel' ? JSON.stringify({ reason: 'Поломка транспорта' }) : undefined,
        }
      );
      showMessage($('courierMessage'), label, 'ok');
      $('courierResponse').textContent = JSON.stringify(body, null, 2);
      state.delivery = body;
      if (state.order) {
        state.order.status = body.status;
        renderOrder();
      }
      renderDelivery();
      await refreshCurrent();
      await refreshEvents();
    } catch (error) {
      $('courierResponse').textContent = JSON.stringify(error.body || { message: error.message }, null, 2);
      showMessage($('courierMessage'), `Ошибка: ${formatError(error)}`, 'err');
    }
  }

  async function waitForDelivery() {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const delivery = await refreshCurrent();
      if (delivery && delivery.status !== 'SEARCHING_COURIER') return delivery;
      await sleep(1000);
    }
    return null;
  }

  async function runScenario() {
    if (state.busy) return;
    state.busy = true;
    $('createBtn').disabled = true;
    $('scenarioBtn').disabled = true;
    try {
      if (!state.token && !(await login())) throw new Error('Не удалось войти курьером');
      await setAvailable();
      await updateLocation();
      await createOrder();

      const delivery = await waitForDelivery();
      if (!delivery) throw new Error('Курьер не назначен за 12 секунд');

      for (const path of ['/accept', '/pickup', '/start', '/complete']) {
        await performAction(path, ACTION_LABELS[path]);
        await sleep(250);
      }
      await sleep(6000);
      await refreshEvents();
      showMessage($('orderMessage'), 'Полный сценарий выполнен: заказ доставлен', 'ok');
    } catch (error) {
      showMessage($('orderMessage'), `Сценарий остановлен: ${formatError(error)}`, 'err');
    } finally {
      state.busy = false;
      $('createBtn').disabled = false;
      $('scenarioBtn').disabled = false;
    }
  }

  async function clearEvents() {
    try {
      await fetchJson(cfg.orderApi, '/api/events/clear', { method: 'POST' });
      await refreshEvents();
    } catch (error) {
      showMessage($('orderMessage'), `Не удалось очистить события: ${formatError(error)}`, 'err');
    }
  }

  function bind() {
    $('orderForm').addEventListener('submit', (event) => {
      event.preventDefault();
      if (!state.busy) createOrder().catch(() => {});
    });
    $('scenarioBtn').addEventListener('click', runScenario);
    $('loginBtn').addEventListener('click', login);
    $('refreshBtn').addEventListener('click', refreshEvents);
    $('clearBtn').addEventListener('click', clearEvents);

    document.querySelectorAll('[data-action]').forEach((button) => {
      button.addEventListener('click', () => {
        const path = button.dataset.action;
        performAction(path, ACTION_LABELS[path] || 'Действие выполнено');
      });
    });

    $('courierLink').href = cfg.courierApi;
    $('orderLink').href = cfg.orderApi;
    $('swaggerLink').href = `${cfg.courierApi}/api-docs`;
  }

  bind();
  renderOrder();
  renderCourier();
  renderDelivery();
  renderEvents();
  checkHealth();
  refreshEvents();
  setInterval(refreshEvents, 5000);
  setInterval(checkHealth, 20000);
})();

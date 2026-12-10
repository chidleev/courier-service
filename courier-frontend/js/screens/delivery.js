/**
 * Карточка доставки: данные, карта маршрута, этапы и действия курьера.
 * Следующее действие вычисляется из статуса (nextAction), а переходы
 * окончательно проверяет сервер. Активные доставки опрашиваются каждые 5 секунд.
 */
import { api, apiErrorMessage } from '../api.js?v=4';
import { refreshCourier, startShift } from '../actions.js?v=4';
import { createRouteMap, destroyMap } from '../map.js?v=4';
import { store } from '../store.js?v=4';
import {
  esc,
  flash,
  formatDateTime,
  formatMeters,
  formatMinutes,
  mapsRouteUrl,
  setBusy,
  statusHtml,
  statusMeta,
} from '../ui.js?v=4';

export const title = 'Доставка';

const ACTIVE = ['SEARCHING_COURIER', 'COURIER_ASSIGNED', 'PICKED_UP', 'DELIVERING'];

/** Какое действие доступно курьеру при текущем статусе доставки. */
function nextAction(delivery) {
  if (delivery.status === 'COURIER_ASSIGNED') {
    if (!delivery.acceptedAt) {
      return {
        action: 'accept',
        label: 'Принять заказ',
        text: 'Подтвердите, что берёте заказ.',
        message: 'Заказ принят',
      };
    }
    return {
      action: 'pickup',
      label: 'Подтвердить получение в ресторане',
      text: 'Подтвердите, что забрали заказ.',
      message: 'Получение в ресторане подтверждено',
    };
  }
  if (delivery.status === 'PICKED_UP') {
    return {
      action: 'start',
      label: 'Начать доставку',
      text: 'Начните движение к клиенту.',
      message: 'Доставка начата',
    };
  }
  if (delivery.status === 'DELIVERING') {
    return {
      action: 'complete',
      label: 'Завершить доставку',
      text: 'Подтвердите, что заказ передан клиенту.',
      message: 'Доставка завершена',
    };
  }
  return null;
}

/** Таблица основных данных доставки. */
function dataTable(delivery) {
  return `
    <table class="table data">
      <tr><th>Номер заказа</th><td class="mono">${esc(delivery.orderId)}</td></tr>
      <tr><th>Номер доставки</th><td class="mono">${esc(delivery.id)}</td></tr>
      <tr><th>Ресторан</th><td>${esc(delivery.pickupAddress)}</td></tr>
      <tr><th>Адрес доставки</th><td>${esc(delivery.deliveryAddress)}</td></tr>
      <tr><th>Расстояние</th><td>${esc(formatMeters(delivery.distanceMeters))}</td></tr>
      <tr><th>Время в пути</th><td>${esc(formatMinutes(delivery.estimatedMinutes))}</td></tr>
      <tr><th>До ресторана</th><td>${esc(formatMeters(delivery.courierToPickupMeters))}</td></tr>
      <tr><th>Создана</th><td>${esc(formatDateTime(delivery.createdAt))}</td></tr>
      <tr><th>Обновлена</th><td>${esc(formatDateTime(delivery.updatedAt))}</td></tr>
      ${
        delivery.courier
          ? `<tr><th>Курьер</th><td>${esc(delivery.courier.name)} · ${esc(delivery.courier.phone)}</td></tr>`
          : ''
      }
    </table>
  `;
}

/** Хронология этапов доставки по сохранённым отметкам времени. */
function stepsTable(delivery) {
  const rows = [
    ['Создана', delivery.createdAt],
    ['Назначена', delivery.assignedAt],
    ['Принята курьером', delivery.acceptedAt],
    ['Получена в ресторане', delivery.pickedUpAt],
    ['В пути', delivery.startedAt],
    ['Завершена', delivery.completedAt],
  ];
  return `
    <table class="table">
      <thead><tr><th>Этап</th><th>Время</th></tr></thead>
      <tbody>
        ${rows
          .map(
            ([label, time]) =>
              `<tr><td>${esc(label)}</td><td>${time ? esc(formatDateTime(time)) : '—'}</td></tr>`
          )
          .join('')}
        ${
          delivery.status === 'CANCELLED'
            ? `<tr><td>Отменена</td><td>${esc(formatDateTime(delivery.cancelledAt))}${delivery.cancelReason ? ` — ${esc(delivery.cancelReason)}` : ''}</td></tr>`
            : ''
        }
      </tbody>
    </table>
  `;
}

/** Блок действий: этап, отмена с причиной или подсказка для ожидания курьера. */
function actions(delivery) {
  if (delivery.status === 'COMPLETED') {
    return `
      <h2>Действия</h2>
      <p class="ok">Доставка завершена. Заказ передан клиенту.</p>
      <p><a href="#/">К смене</a></p>
    `;
  }

  if (delivery.status === 'CANCELLED') {
    return `
      <h2>Действия</h2>
      <p class="error">Доставка отменена${delivery.cancelReason ? `: ${esc(delivery.cancelReason)}` : '.'}</p>
      <p><a href="#/">К смене</a></p>
    `;
  }

  if (delivery.status === 'SEARCHING_COURIER') {
    const courierStatus = store.courier?.status;
    const button =
      courierStatus === 'OFFLINE'
        ? '<p><button type="button" class="primary" data-start-shift>Начать смену</button></p>'
        : courierStatus === 'AVAILABLE'
          ? '<p><button type="button" data-refresh>Проверить статус</button></p>'
          : '<p><a href="#/">К смене</a></p>';
    return `
      <h2>Действия</h2>
      <p>
        ${
          courierStatus === 'OFFLINE'
            ? 'Заказ ожидает курьера. Начните смену — Courier Service сможет назначить его вам.'
            : courierStatus === 'AVAILABLE'
              ? 'Заказ ожидает курьера. Назначение выполняется автоматически.'
              : 'Сначала завершите текущую доставку.'
        }
      </p>
      ${button}
    `;
  }

  const next = nextAction(delivery);
  if (!next) return '';

  return `
    <h2>Действия</h2>
    <p>${esc(next.text)}</p>
    <p><button type="button" class="primary" data-next="${next.action}">${esc(next.label)}</button></p>
    <details class="cancel">
      <summary>Отменить доставку</summary>
      <form id="cancelForm">
        <label>Причина отмены
          <input name="reason" maxlength="255" placeholder="не менее 3 символов">
        </label>
        <p class="error" data-cancel-error hidden></p>
        <p><button type="submit" class="danger">Отменить доставку</button></p>
      </form>
    </details>
  `;
}

function deliveryContent(delivery) {
  const mapUrl = mapsRouteUrl(delivery);
  return `
    <p>Статус: ${statusHtml(delivery.status)}</p>
    <h2>Данные</h2>
    ${dataTable(delivery)}

    <h2>Карта</h2>
    <div class="map" data-route-map>
      <div class="map-empty">Загрузка карты…</div>
    </div>
    ${mapUrl ? `<p><a href="${esc(mapUrl)}" target="_blank" rel="noreferrer">Открыть маршрут на карте</a></p>` : ''}

    <h2>Этапы</h2>
    ${stepsTable(delivery)}

    ${actions(delivery)}
  `;
}

function errorContent(error) {
  return `
    <p class="error">Не удалось открыть доставку: ${esc(apiErrorMessage(error))}</p>
    <p><button type="button" data-retry>Повторить</button></p>
  `;
}

export function render() {
  return `
    <p><a href="#/">← К смене</a></p>
    <h1>Доставка</h1>
    <div id="deliveryContent">Загрузка…</div>
  `;
}

export async function init(ctx, root) {
  const id = ctx.params.id;
  let delivery = null;
  let error = null;
  let mapInstance = null;
  let timer = null;
  let busy = false;

  const content = root.querySelector('#deliveryContent');

  const paint = () => {
    destroyMap(mapInstance);
    mapInstance = null;

    if (error) {
      content.innerHTML = errorContent(error);
      return;
    }

    if (!delivery) {
      content.textContent = 'Загрузка…';
      return;
    }

    content.innerHTML = deliveryContent(delivery);
    const mapElement = content.querySelector('[data-route-map]');
    if (mapElement) mapInstance = createRouteMap(mapElement, delivery);
  };

  const startPolling = () => {
    if (timer || !delivery || !ACTIVE.includes(delivery.status)) return;
    timer = setInterval(poll, 5000);
  };

  const load = async () => {
    try {
      const [courier, item] = await Promise.all([
        api.me({ token: store.token, signal: ctx.signal }),
        api.getDelivery(id, { token: store.token, signal: ctx.signal }),
      ]);
      store.updateCourier(courier);
      ctx.refreshShell();
      delivery = item;
      error = null;
    } catch (requestError) {
      if (requestError.name === 'AbortError' || ctx.signal?.aborted) return;
      error = requestError;
    }
  };

  const runAction = async (action, button) => {
    const next = nextAction(delivery);
    if (!next || next.action !== action || busy) return;
    busy = true;
    setBusy(button, true, 'Выполняется…');
    try {
      delivery = await api.deliveryAction(delivery.id, action, {
        token: store.token,
        signal: ctx.signal,
      });
      flash(next.message);
      await refreshCourier(ctx);
      paint();
    } catch (requestError) {
      if (ctx.signal?.aborted) return;
      if (button.isConnected) setBusy(button, false);
      flash(apiErrorMessage(requestError), 'error');
    } finally {
      busy = false;
    }
  };

  const cancel = async (form) => {
    if (busy) return;
    const reason = form.elements.reason.value.trim();
    const errorElement = form.querySelector('[data-cancel-error]');
    if (reason.length < 3) {
      errorElement.textContent = 'Причина отмены — не менее 3 символов';
      errorElement.hidden = false;
      return;
    }

    const button = form.querySelector('button[type="submit"]');
    busy = true;
    errorElement.hidden = true;
    setBusy(button, true, 'Отмена…');
    try {
      delivery = await api.deliveryAction(delivery.id, 'cancel', {
        token: store.token,
        body: { reason },
        signal: ctx.signal,
      });
      flash('Доставка отменена');
      await refreshCourier(ctx);
      paint();
    } catch (requestError) {
      if (ctx.signal?.aborted) return;
      busy = false;
      setBusy(button, false);
      errorElement.textContent = apiErrorMessage(requestError);
      errorElement.hidden = false;
    } finally {
      busy = false;
    }
  };

  const poll = async () => {
    if (busy || !delivery || !ACTIVE.includes(delivery.status)) return;
    try {
      const updated = await api.getDelivery(delivery.id, {
        token: store.token,
        signal: ctx.signal,
      });
      if (updated.status !== delivery.status || updated.updatedAt !== delivery.updatedAt) {
        const previousStatus = delivery.status;
        delivery = updated;
        paint();
        if (previousStatus !== delivery.status) {
          flash(`Статус доставки: ${statusMeta(delivery.status).label}`);
          await refreshCourier(ctx);
        }
      }
    } catch (requestError) {
      if (requestError.name === 'AbortError' || ctx.signal?.aborted) return;
      if (requestError.status === 403 || requestError.status === 404) {
        error = requestError;
        clearInterval(timer);
        timer = null;
        paint();
      }
    }
  };

  root.addEventListener('click', async (event) => {
    if (event.target.closest('[data-retry]')) {
      error = null;
      content.textContent = 'Загрузка…';
      await load();
      paint();
      startPolling();
      return;
    }

    const refresh = event.target.closest('[data-refresh]');
    if (refresh) {
      setBusy(refresh, true, 'Обновление…');
      await load();
      paint();
      startPolling();
      flash('Статус обновлён');
      return;
    }

    const start = event.target.closest('[data-start-shift]');
    if (start) {
      setBusy(start, true, 'Начало…');
      try {
        await startShift(ctx);
        await load();
        paint();
        startPolling();
      } catch {
        if (start.isConnected) setBusy(start, false);
      }
      return;
    }

    const next = event.target.closest('[data-next]');
    if (next) {
      await runAction(next.dataset.next, next);
    }
  });

  root.addEventListener('submit', async (event) => {
    if (event.target.id !== 'cancelForm') return;
    event.preventDefault();
    await cancel(event.target);
  });

  await load();
  paint();
  startPolling();

  return () => {
    clearInterval(timer);
    destroyMap(mapInstance);
    mapInstance = null;
  };
}

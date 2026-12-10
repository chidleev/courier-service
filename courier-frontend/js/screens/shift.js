/**
 * Главный экран смены: статус курьера, показатели, активная доставка и очередь
 * заказов без курьера. Данные обновляются опросом каждые 6 секунд.
 */
import { api, apiErrorMessage } from '../api.js?v=4';
import { endShift, refreshCourier, startShift } from '../actions.js?v=4';
import { store } from '../store.js?v=4';
import {
  courierMeta,
  deliveriesWord,
  esc,
  flash,
  formatDateTime,
  formatMeters,
  formatMinutes,
  setBusy,
  statusHtml,
  statusMeta,
} from '../ui.js?v=4';

export const title = 'Смена';

const state = {
  current: null,
  available: [],
  availableTotal: 0,
  completed: 0,
  cancelled: 0,
  error: null,
};

export function render() {
  return `
    <h1>Смена</h1>
    <div id="shiftContent">Загрузка…</div>
  `;
}

function activeDelivery() {
  const current = state.current;
  if (!current) {
    return '<p class="empty">Активной доставки нет.</p>';
  }
  return `
    <table class="table data">
      <tr><th>Номер заказа</th><td class="mono">${esc(current.orderId)}</td></tr>
      <tr><th>Статус</th><td>${statusHtml(current.status)}</td></tr>
      <tr><th>Ресторан</th><td>${esc(current.pickupAddress)}</td></tr>
      <tr><th>Адрес доставки</th><td>${esc(current.deliveryAddress)}</td></tr>
      <tr><th>Расстояние</th><td>${esc(formatMeters(current.distanceMeters))}</td></tr>
      <tr><th>Ожидаемое время</th><td>${esc(formatMinutes(current.estimatedMinutes))}</td></tr>
      <tr><th>Назначена</th><td>${esc(formatDateTime(current.assignedAt))}</td></tr>
    </table>
    <p><a href="#/deliveries/${esc(current.id)}">Открыть доставку</a></p>
  `;
}

function queue() {
  if (!state.available.length) {
    return '<p class="empty">Заказов, ожидающих курьера, нет.</p>';
  }
  return `
    <table class="table">
      <thead>
        <tr>
          <th>Создан</th>
          <th>Ресторан</th>
          <th>Адрес доставки</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        ${state.available
          .map(
            (item) => `
          <tr>
            <td>${esc(formatDateTime(item.createdAt))}</td>
            <td>${esc(item.pickupAddress)}</td>
            <td>${esc(item.deliveryAddress)}</td>
            <td class="actions-cell"><a href="#/deliveries/${esc(item.id)}">Открыть</a></td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
  `;
}

function paint(root) {
  const content = root.querySelector('#shiftContent');
  if (!content) return;

  if (state.error) {
    content.innerHTML = `
      <p class="error">Не удалось загрузить данные: ${esc(apiErrorMessage(state.error))}</p>
      <p><button type="button" data-action="retry">Повторить</button></p>
    `;
    return;
  }

  const courier = store.courier;
  const meta = courierMeta(courier?.status);
  const isOffline = courier?.status === 'OFFLINE';
  const isBusy = courier?.status === 'BUSY';

  const toggleButton = isBusy
    ? ''
    : `<button type="button" class="${isOffline ? 'primary' : ''}" data-action="${isOffline ? 'start' : 'end'}">
        ${isOffline ? 'Начать смену' : 'Завершить смену'}
      </button>`;

  content.innerHTML = `
    <div class="toolbar">
      <span>Курьер: <b>${esc(courier?.name || '—')}</b></span>
      <span>Статус: <b class="status status-${meta.tone}">${esc(meta.label)}</b></span>
      <span class="spacer"></span>
      ${toggleButton}
      <button type="button" data-action="refresh">Обновить</button>
    </div>
    <p class="muted">
      ${
        isOffline
          ? 'Вы не на смене. Заказы не назначаются, пока смена не начата.'
          : isBusy
            ? 'Выполняется доставка. Новые заказы не назначаются до её завершения.'
            : 'Вы доступны для назначения заказов.'
      }
    </p>

    <h2>Показатели</h2>
    <table class="table">
      <tr><th>Завершено</th><th>Отменено</th><th>Ждут курьера</th></tr>
      <tr>
        <td>${state.completed}</td>
        <td>${state.cancelled}</td>
        <td>${state.availableTotal}</td>
      </tr>
    </table>

    <h2>Активная доставка</h2>
    ${activeDelivery()}

    <h2>Заказы без курьера</h2>
    <p class="muted">Всего: ${state.availableTotal} ${deliveriesWord(state.availableTotal)}. Распределяются автоматически.</p>
    ${queue()}

    <p class="muted">Данные обновляются автоматически каждые 6 секунд.</p>
  `;
}

/** Полная загрузка экрана: профиль, активная доставка, очередь и счётчики. */
async function load(ctx) {
  try {
    const [courier, current, available, completed, cancelled] = await Promise.all([
      api.me({ token: store.token, signal: ctx.signal }),
      api.currentDelivery({ token: store.token, signal: ctx.signal }),
      api.availableDeliveries({ token: store.token, limit: 20, signal: ctx.signal }),
      api.listDeliveries({
        token: store.token,
        status: 'COMPLETED',
        limit: 1,
        signal: ctx.signal,
      }),
      api.listDeliveries({
        token: store.token,
        status: 'CANCELLED',
        limit: 1,
        signal: ctx.signal,
      }),
    ]);

    store.updateCourier(courier);
    ctx.refreshShell();

    state.current = current;
    state.available = available.items || [];
    state.availableTotal = available.total || state.available.length;
    state.completed = completed.total || 0;
    state.cancelled = cancelled.total || 0;
    state.error = null;
  } catch (error) {
    if (error.name === 'AbortError' || ctx.signal?.aborted) return;
    state.error = error;
  }
}

/** Лёгкий опрос: обновляет активную доставку и очередь, не перерисовывая всё. */
async function poll(ctx, root) {
  if (state.error) return;
  try {
    const previous = state.current;
    const current = await api.currentDelivery({ token: store.token, signal: ctx.signal });
    const available = await api.availableDeliveries({
      token: store.token,
      limit: 20,
      signal: ctx.signal,
    });

    if (current && !previous) {
      await refreshCourier(ctx);
      flash(`Назначена доставка: ${current.pickupAddress}`);
    } else if (!current && previous) {
      await refreshCourier(ctx);
      flash('Активная доставка завершена или отменена');
    } else if (previous && current && previous.status !== current.status) {
      flash(`Статус доставки: ${statusMeta(current.status).label}`);
    }

    state.current = current;
    state.available = available.items || [];
    state.availableTotal = available.total || state.available.length;
    paint(root);
  } catch (error) {
    if (error.name === 'AbortError' || ctx.signal?.aborted) return;
    /* временная ошибка сети: оставляем последние данные */
  }
}

export async function init(ctx, root) {
  const timer = setInterval(() => poll(ctx, root), 6000);

  const runAction = async (action, button) => {
    if (action === 'refresh' || action === 'retry') {
      setBusy(button, true, 'Обновление…');
      await load(ctx);
      paint(root);
      if (!state.error) await refreshCourier(ctx);
      return;
    }
    if (action === 'start') {
      setBusy(button, true, 'Начало…');
      try {
        await startShift(ctx);
        await load(ctx);
        paint(root);
      } catch {
        if (button.isConnected) setBusy(button, false);
      }
      return;
    }
    if (action === 'end') {
      setBusy(button, true, 'Завершение…');
      try {
        await endShift(ctx);
        await load(ctx);
        paint(root);
      } catch {
        if (button.isConnected) setBusy(button, false);
      }
    }
  };

  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    runAction(button.dataset.action, button).catch(() => {});
  });

  await load(ctx);
  paint(root);

  return () => clearInterval(timer);
}

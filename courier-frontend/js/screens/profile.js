/**
 * Профиль курьера: данные учётной записи, последняя геопозиция и действия
 * «Обновить геопозицию» / «Выйти».
 */
import { api, apiErrorMessage } from '../api.js?v=4';
import { updateLocationInteractive } from '../actions.js?v=4';
import { store } from '../store.js?v=4';
import {
  courierMeta,
  esc,
  formatDateTime,
  formatRelative,
} from '../ui.js?v=4';

export const title = 'Профиль';

export function render() {
  return `
    <h1>Профиль курьера</h1>
    <div id="profileContent">Загрузка…</div>
  `;
}

function table(courier) {
  const location = courier.location || {};
  const meta = courierMeta(courier.status);
  return `
    <table class="table data">
      <tr><th>Имя</th><td>${esc(courier.name)}</td></tr>
      <tr><th>Телефон</th><td>${esc(courier.phone)}</td></tr>
      <tr><th>Статус</th><td><span class="status status-${meta.tone}">${esc(meta.label)}</span></td></tr>
      <tr><th>Широта</th><td>${Number.isFinite(location.latitude) ? esc(location.latitude.toFixed(6)) : '—'}</td></tr>
      <tr><th>Долгота</th><td>${Number.isFinite(location.longitude) ? esc(location.longitude.toFixed(6)) : '—'}</td></tr>
      <tr><th>Геопозиция обновлена</th><td>${esc(formatRelative(location.updatedAt))}</td></tr>
      <tr><th>Создан</th><td>${esc(formatDateTime(courier.createdAt))}</td></tr>
      <tr><th>ID</th><td class="mono">${esc(courier.id)}</td></tr>
    </table>
  `;
}

export async function init(ctx, root) {
  const content = root.querySelector('#profileContent');

  const paint = () => {
    content.innerHTML = `
      ${table(store.courier)}
      <p>
        <button type="button" class="primary" data-location>Обновить геопозицию</button>
        <button type="button" class="danger" data-logout>Выйти</button>
      </p>
    `;
  };

  const load = async () => {
    try {
      const courier = await api.me({ token: store.token, signal: ctx.signal });
      store.updateCourier(courier);
      ctx.refreshShell();
      paint();
    } catch (error) {
      if (error.name === 'AbortError' || ctx.signal?.aborted) return;
      content.innerHTML = `
        <p class="error">${esc(apiErrorMessage(error))}</p>
        <p><button type="button" data-retry>Повторить</button></p>
      `;
    }
  };

  root.addEventListener('click', async (event) => {
    if (event.target.closest('[data-retry]')) {
      content.textContent = 'Загрузка…';
      await load();
      return;
    }

    const locationButton = event.target.closest('[data-location]');
    if (locationButton) {
      await updateLocationInteractive(ctx, locationButton);
      await load();
      return;
    }

    if (event.target.closest('[data-logout]')) {
      ctx.logout();
    }
  });

  if (!store.courier) {
    content.textContent = 'Загрузка…';
  } else {
    paint();
  }
  await load();
}

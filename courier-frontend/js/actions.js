/** Общие действия курьера: смена и геопозиция. */

import { api, apiErrorMessage } from './api.js?v=4';
import { store } from './store.js?v=4';
import { flash } from './ui.js?v=4';

const DEFAULT_LOCATION = { latitude: 47.215, longitude: 38.925 };

function currentLocation() {
  const location = store.courier?.location;
  if (
    location &&
    Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude)
  ) {
    return { latitude: location.latitude, longitude: location.longitude };
  }
  return null;
}

function browserLocation(timeout = 9000) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Браузер не поддерживает геолокацию'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }),
      (error) => reject(new Error(error.message || 'Не удалось определить геопозицию')),
      { enableHighAccuracy: false, timeout, maximumAge: 60000 }
    );
  });
}

async function geolocationGranted() {
  if (!navigator.permissions?.query) return false;
  try {
    const result = await navigator.permissions.query({ name: 'geolocation' });
    return result.state === 'granted';
  } catch {
    return false;
  }
}

async function resolveLocation({ interactive = false } = {}) {
  if (interactive || (await geolocationGranted())) {
    try {
      return await browserLocation(interactive ? 12000 : 6000);
    } catch {
      if (interactive) throw new Error('Браузер не дал доступ к геопозиции');
    }
  }
  return currentLocation() || DEFAULT_LOCATION;
}

async function sendLocation(location) {
  const courier = await api.updateLocation(location, { token: store.token });
  store.updateCourier(courier);
  return courier;
}

export async function startShift(ctx) {
  const courier = store.courier;
  if (!courier) return null;
  if (courier.status === 'BUSY') {
    flash('Сначала завершите текущую доставку', 'error');
    return courier;
  }
  if (courier.status === 'AVAILABLE') {
    flash('Вы уже на смене');
    return courier;
  }

  try {
    const location = await resolveLocation();
    await sendLocation(location);
    const updated = await api.setCourierStatus('AVAILABLE', { token: store.token });
    store.updateCourier(updated);
    ctx.refreshShell();
    flash('Смена началась');
    return updated;
  } catch (error) {
    flash(apiErrorMessage(error), 'error');
    throw error;
  }
}

export async function endShift(ctx) {
  if (store.courier?.status === 'BUSY') {
    flash('Нельзя завершить смену во время доставки', 'error');
    return store.courier;
  }
  try {
    const updated = await api.setCourierStatus('OFFLINE', { token: store.token });
    store.updateCourier(updated);
    ctx.refreshShell();
    flash('Смена завершена');
    return updated;
  } catch (error) {
    flash(apiErrorMessage(error), 'error');
    throw error;
  }
}

export async function refreshCourier(ctx) {
  try {
    const courier = await api.me({ token: store.token });
    store.updateCourier(courier);
    ctx.refreshShell();
    return courier;
  } catch {
    return store.courier;
  }
}

/** Кнопка «Обновить геопозицию» на странице профиля. */
export async function updateLocationInteractive(ctx, button) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = 'Определяем…';
  try {
    const position = await browserLocation(12000);
    const courier = await sendLocation(position);
    ctx.refreshShell();
    flash(
      `Геопозиция обновлена: ${courier.location.latitude.toFixed(4)}, ${courier.location.longitude.toFixed(4)}`
    );
    return courier;
  } catch (error) {
    flash(apiErrorMessage(error), 'error');
    return null;
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

/** Форматирование и минимальные UI-помощники. */

export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export const STATUS_META = {
  SEARCHING_COURIER: { label: 'Ищем курьера', tone: 'waiting' },
  COURIER_ASSIGNED: { label: 'Назначена', tone: 'assigned' },
  PICKED_UP: { label: 'Получена', tone: 'progress' },
  DELIVERING: { label: 'В пути', tone: 'progress' },
  COMPLETED: { label: 'Завершена', tone: 'done' },
  CANCELLED: { label: 'Отменена', tone: 'failed' },
};

export function statusMeta(status) {
  return STATUS_META[status] || { label: status || '—', tone: 'waiting' };
}

export function statusHtml(status) {
  const meta = statusMeta(status);
  return `<span class="status status-${meta.tone}">${esc(meta.label)}</span>`;
}

export const COURIER_META = {
  OFFLINE: { label: 'не на смене', tone: 'waiting' },
  AVAILABLE: { label: 'на смене', tone: 'done' },
  BUSY: { label: 'выполняет доставку', tone: 'assigned' },
};

export function courierMeta(status) {
  return COURIER_META[status] || { label: status || '—', tone: 'waiting' };
}

const MONTHS = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

function toDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function pad(value) {
  return String(value).padStart(2, '0');
}

export function formatDate(value) {
  const date = toDate(value);
  if (!date) return '—';
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatTime(value) {
  const date = toDate(value);
  if (!date) return '—';
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatDateTime(value) {
  const date = toDate(value);
  if (!date) return '—';
  return `${formatDate(date)}, ${formatTime(date)}`;
}

export function formatRelative(value) {
  const date = toDate(value);
  if (!date) return '—';
  const diff = Date.now() - date.getTime();
  if (diff < 0) return 'только что';
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'только что';
  if (minutes < 60) return `${minutes} мин назад`;
  return formatDateTime(date);
}

export function plural(number, forms) {
  const value = Math.abs(Number(number) || 0);
  const last10 = value % 10;
  const last100 = value % 100;
  if (last10 === 1 && last100 !== 11) return forms[0];
  if (last10 >= 2 && last10 <= 4 && (last100 < 12 || last100 > 14)) return forms[1];
  return forms[2];
}

export function deliveriesWord(number) {
  return plural(number, ['доставка', 'доставки', 'доставок']);
}

export function formatMeters(meters) {
  const value = Number(meters);
  if (!Number.isFinite(value) || value <= 0) return '—';
  if (value < 1000) return `${Math.round(value)} м`;
  const km = value / 1000;
  return `${km >= 10 ? Math.round(km) : km.toFixed(1).replace('.', ',')} км`;
}

export function formatMinutes(minutes) {
  const value = Number(minutes);
  if (!Number.isFinite(value) || value <= 0) return '—';
  return `${Math.round(value)} мин`;
}

let flashTimer = null;

/** Простое сообщение под шапкой страницы. */
export function flash(message, type = 'ok') {
  const element = document.getElementById('flash');
  if (!element) return;
  element.textContent = message;
  element.className = `flash ${type}`;
  element.hidden = false;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    element.hidden = true;
  }, 6000);
}

export function setBusy(button, busy, busyText = 'Подождите…') {
  if (!button) return;
  if (busy) {
    if (!button.dataset.idleText) button.dataset.idleText = button.textContent;
    button.disabled = true;
    button.textContent = busyText;
  } else {
    button.disabled = false;
    if (button.dataset.idleText) {
      button.textContent = button.dataset.idleText;
      delete button.dataset.idleText;
    }
  }
}

export function mapsRouteUrl(delivery) {
  if (!delivery) return null;
  const from = [delivery.pickupLatitude, delivery.pickupLongitude];
  const to = [delivery.deliveryLatitude, delivery.deliveryLongitude];
  if (!from.every(Number.isFinite) || !to.every(Number.isFinite)) return null;
  const rtext = `${from[0]},${from[1]}~${to[0]},${to[1]}`;
  return `https://yandex.ru/maps/?rtext=${encodeURIComponent(rtext)}&rtt=auto`;
}

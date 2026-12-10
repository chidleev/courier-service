/** Индикаторы доступности Courier Service и Order Service в подвале страницы. */
import { api } from './api.js?v=4';

let inFlight = null;

const LABELS = {
  courier: 'Courier Service',
  order: 'Order Service',
};

function paint(name, ok, detail) {
  document.querySelectorAll(`[data-health="${name}"]`).forEach((element) => {
    element.textContent = `${LABELS[name]}: ${ok ? 'доступен' : 'недоступен'}`;
    element.className = `health ${ok ? 'ok' : 'fail'}`;
    element.title = detail || '';
  });
}

/** Проверяет Courier Service и Order Service, обновляет индикаторы. */
export function refreshHealth() {
  if (inFlight) return inFlight;

  inFlight = Promise.allSettled([api.health(), api.orderHealth()])
    .then(([courier, order]) => {
      const courierOk =
        courier.status === 'fulfilled' &&
        courier.value?.status === 'ok' &&
        courier.value?.database === 'up';
      const orderOk =
        order.status === 'fulfilled' && order.value?.orderService === 'up';

      paint(
        'courier',
        courierOk,
        courierOk
          ? 'Courier Service и база данных доступны'
          : courier.reason?.message || 'Courier Service недоступен'
      );
      paint(
        'order',
        orderOk,
        orderOk
          ? 'Order Service доступен'
          : order.reason?.message || 'Order Service недоступен'
      );

      return { courier: courierOk, order: orderOk };
    })
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}

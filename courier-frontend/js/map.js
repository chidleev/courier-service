/** Карта маршрута доставки на Leaflet + OpenStreetMap. */

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

function hasCoordinates(lat, lon) {
  if (lat === null || lat === undefined || lat === '' || lon === null || lon === undefined || lon === '') {
    return false;
  }
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lon));
}

function pinIcon(label, variant) {
  return window.L.divIcon({
    className: 'map-marker-wrap',
    html: `<span class="map-marker map-marker-${variant}">${label}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
  });
}

/**
 * Рисует карту с точками A и B и пунктирной линией между ними.
 * Возвращает объект Leaflet или null, если координат/библиотеки нет.
 */
export function createRouteMap(container, delivery) {
  if (!container || !window.L || !delivery) return null;

  const from = [Number(delivery.pickupLatitude), Number(delivery.pickupLongitude)];
  const to = [Number(delivery.deliveryLatitude), Number(delivery.deliveryLongitude)];

  if (!hasCoordinates(from[0], from[1]) || !hasCoordinates(to[0], to[1])) {
    container.innerHTML = '<div class="map-empty">Координаты маршрута не указаны</div>';
    return null;
  }

  container.innerHTML = '';

  const map = window.L.map(container, {
    zoomControl: true,
    scrollWheelZoom: false,
    attributionControl: true,
  });

  window.L
    .tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: ATTRIBUTION,
    })
    .addTo(map);

  window.L
    .marker(from, { icon: pinIcon('A', 'a'), title: 'Ресторан' })
    .addTo(map)
    .bindPopup(`<strong>Забрать</strong><br>${escapeHtml(delivery.pickupAddress)}`);

  window.L
    .marker(to, { icon: pinIcon('B', 'b'), title: 'Клиент' })
    .addTo(map)
    .bindPopup(`<strong>Доставить</strong><br>${escapeHtml(delivery.deliveryAddress)}`);

  const geometry = Array.isArray(delivery.routeGeometry)
    ? delivery.routeGeometry
        .filter((point) => hasCoordinates(point?.latitude, point?.longitude))
        .map((point) => [Number(point.latitude), Number(point.longitude)])
    : [];
  const line = geometry.length > 1 ? geometry : [from, to];

  window.L
    .polyline(line, {
      color: '#ef5b25',
      weight: 3.5,
      opacity: 0.85,
      dashArray: geometry.length > 1 ? null : '7 8',
      lineCap: 'round',
    })
    .addTo(map);

  map.fitBounds(window.L.latLngBounds(line).pad(0.35), { maxZoom: 15 });

  // Контейнер мог быть скрыт/перестроен — пересчитываем после вставки в DOM.
  setTimeout(() => map.invalidateSize(), 80);
  return map;
}

export function destroyMap(map) {
  if (map && typeof map.remove === 'function') {
    map.remove();
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

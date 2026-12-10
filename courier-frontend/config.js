/**
 * Адрес API Courier Service.
 *
 * Локально используется localhost, на хостинге — опубликованный HTTPS-адрес.
 * Адрес можно переопределить query-параметром:
 *   index.html?courierApi=http://localhost:3000
 */
(function () {
  const params = new URLSearchParams(window.location.search);
  const isLocal =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '';

  const defaultCourierApi = isLocal
    ? 'http://localhost:3000'
    : 'https://courier-service.dielve.serv00.net';

  window.PLATFORM_CONFIG = Object.freeze({
    courierApi: (params.get('courierApi') || defaultCourierApi).replace(/\/+$/, ''),
  });
})();

/**
 * Адреса API платформы.
 * На Serv00 используются опубликованные HTTPS-адреса,
 * при локальном запуске – localhost.
 */
(function () {
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  window.PLATFORM_CONFIG = {
    courierApi: local
      ? 'http://localhost:3000'
      : 'https://courier-service.dielve.serv00.net',
    orderApi: local
      ? 'http://localhost:4000'
      : 'https://order-service.example', // заменить на URL API одногруппника
  };
})();

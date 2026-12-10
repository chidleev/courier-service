'use strict';

/**
 * HTTP-клиент Order Service. Отправляет исходящие webhook-события на
 * ORDER_SERVICE_WEBHOOK_URL и проверяет доступность партнёрского сервиса
 * через его /health. Токен передаётся заголовком X-Service-Token.
 */
const axios = require('axios');

const config = require('../config');
const logger = require('../utils/logger');
const { UpstreamError } = require('../domain/errors');

const http = axios.create({
  baseURL: config.orderService.webhookUrl,
  timeout: config.orderService.timeoutMs,
  headers: { 'X-Service-Token': config.auth.serviceToken },
  // Полный URL задаётся в конфигурации, поэтому baseURL используется как адрес.
  validateStatus: (status) => status >= 200 && status < 300,
});

/** Выделяет origin из URL webhook-приёмника, чтобы запросить /health. */
function orderServiceBaseUrl() {
  try {
    return new URL(config.orderService.webhookUrl).origin;
  } catch {
    return null;
  }
}

/**
 * Проверяет доступность Order Service по его /health.
 * Вызывается с сервера, чтобы не зависеть от CORS браузера.
 */
async function checkHealth() {
  const baseUrl = orderServiceBaseUrl();
  if (!baseUrl) {
    return { up: false, error: 'Некорректный ORDER_SERVICE_WEBHOOK_URL' };
  }

  try {
    const { data } = await axios.get(`${baseUrl}/health`, {
      timeout: Math.min(config.orderService.timeoutMs, 5000),
      validateStatus: (status) => status >= 200 && status < 300,
    });
    return { up: data?.status === 'ok', status: data?.status || 'unknown' };
  } catch (error) {
    return {
      up: false,
      error: error.response?.status
        ? `Order Service ответил ${error.response.status}`
        : error.message,
    };
  }
}

/**
 * Отправляет событие в Order Service HTTP-webhook-запросом.
 * Ошибка транспорта или ответ не 2xx считается неуспешной доставкой.
 */
async function sendEvent(event) {
  try {
    const { data } = await http.post('', event, {
      headers: { 'X-Request-Id': event.eventId },
    });
    logger.info('Webhook доставлен в Order Service', {
      eventId: event.eventId,
      eventType: event.eventType,
    });
    return data;
  } catch (error) {
    const status = error.response?.status;
    const message = status
      ? `Order Service ответил ${status}`
      : `Order Service недоступен: ${error.message}`;
    logger.warn('Не удалось доставить webhook в Order Service', {
      eventId: event.eventId,
      eventType: event.eventType,
      message,
    });
    throw new UpstreamError('ORDER_SERVICE_UNAVAILABLE', message);
  }
}

module.exports = { sendEvent, checkHealth };

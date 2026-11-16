'use strict';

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

/**
 * Отправляет событие в Order Service HTTP-webhook-запросом.
 * Ошибка транспорта или ответ не 2xx считается неуспешной доставкой.
 */
async function sendEvent(event) {
  try {
    const { data } = await http.post('', event);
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

module.exports = { sendEvent };

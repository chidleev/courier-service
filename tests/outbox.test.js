'use strict';

/** Проверка Transactional Outbox: постановка, отправка, повторы и backoff. */
jest.mock('../src/integrations/orderServiceClient');

const orderServiceClient = require('../src/integrations/orderServiceClient');
const outboxService = require('../src/services/outboxService');
const config = require('../src/config');
const { OutboxEvent } = require('../src/db/models');
const { OutboxStatus, EventType } = require('../src/domain/enums');

const ORDER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const DELIVERY_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

async function enqueueEvent(overrides = {}) {
  const event = outboxService.buildEvent(EventType.COURIER_ASSIGNED, {
    orderId: ORDER_ID,
    deliveryId: DELIVERY_ID,
    courierId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    estimatedMinutes: 12,
    ...overrides,
  });
  const record = await outboxService.enqueue(event);
  return record;
}

describe('Журнал исходящих событий (outbox)', () => {
  beforeEach(() => {
    orderServiceClient.sendEvent.mockReset();
  });

  it('создаёт запись PENDING при постановке события в очередь', async () => {
    const record = await enqueueEvent();

    expect(record.status).toBe(OutboxStatus.PENDING);
    expect(record.attempts).toBe(0);
    expect(record.payload.eventType).toBe(EventType.COURIER_ASSIGNED);
  });

  it('помечает событие SENT после успешной отправки', async () => {
    orderServiceClient.sendEvent.mockResolvedValue({ ok: true });
    const record = await enqueueEvent();

    const result = await outboxService.dispatchPending();

    expect(result.processed).toBe(1);
    expect(orderServiceClient.sendEvent).toHaveBeenCalledTimes(1);

    const updated = await OutboxEvent.findByPk(record.eventId);
    expect(updated.status).toBe(OutboxStatus.SENT);
    expect(updated.attempts).toBe(1);
    expect(updated.sentAt).toBeTruthy();
    expect(updated.lastError).toBeNull();
  });

  it('помечает событие FAILED и планирует повтор при ошибке', async () => {
    orderServiceClient.sendEvent.mockRejectedValue(new Error('Order Service недоступен'));
    const record = await enqueueEvent();

    await outboxService.dispatchPending();

    const updated = await OutboxEvent.findByPk(record.eventId);
    expect(updated.status).toBe(OutboxStatus.FAILED);
    expect(updated.attempts).toBe(1);
    expect(updated.lastError).toMatch(/недоступен/);
    expect(updated.nextRetryAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('повторяет отправку после наступления времени следующей попытки', async () => {
    orderServiceClient.sendEvent
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce({ ok: true });

    const record = await enqueueEvent();
    await outboxService.dispatchPending();

    await OutboxEvent.update(
      { nextRetryAt: new Date(Date.now() - 1000) },
      { where: { eventId: record.eventId } }
    );

    await outboxService.dispatchPending();

    const updated = await OutboxEvent.findByPk(record.eventId);
    expect(updated.status).toBe(OutboxStatus.SENT);
    expect(updated.attempts).toBe(2);
  });

  it('не отправляет событие, исчерпавшее число попыток', async () => {
    orderServiceClient.sendEvent.mockRejectedValue(new Error('timeout'));
    const record = await enqueueEvent();
    await record.update({
      attempts: config.outbox.maxAttempts,
      status: OutboxStatus.FAILED,
      nextRetryAt: new Date(Date.now() - 1000),
    });

    const result = await outboxService.dispatchPending();

    expect(result.processed).toBe(0);
    expect(orderServiceClient.sendEvent).not.toHaveBeenCalled();
  });

  it('не отправляет событие, время повторной попытки которого не наступило', async () => {
    orderServiceClient.sendEvent.mockResolvedValue({ ok: true });
    const record = await enqueueEvent();
    await record.update({
      status: OutboxStatus.FAILED,
      nextRetryAt: new Date(Date.now() + 60000),
    });

    const result = await outboxService.dispatchPending();

    expect(result.processed).toBe(0);
  });
});

'use strict';

/**
 * Проверка деградации при недоступности картографического сервиса:
 * доставка сохраняется и позже назначается после восстановления.
 */
jest.mock('../src/services/mapsService', () => ({
  getRoute: jest.fn(),
  getMatrix: jest.fn(),
  provider: 'mock',
}));

const mapsService = require('../src/services/mapsService');
const { createCourier, orderReadyEvent } = require('./helpers/factories');
const { sendOrderReady } = require('./helpers/api');
const { Delivery } = require('../src/db/models');
const { DeliveryStatus } = require('../src/domain/enums');

describe('Недоступность картографического сервиса', () => {
  beforeEach(() => {
    mapsService.getRoute.mockReset();
    mapsService.getMatrix.mockReset();
  });

  it('сохраняет доставку в поиске курьера и не теряет заказ', async () => {
    mapsService.getRoute.mockRejectedValue(
      Object.assign(new Error('Maps API недоступен'), { code: 'MAPS_UNAVAILABLE' })
    );
    await createCourier({ latitude: 47.2202, longitude: 38.9211 });

    const event = orderReadyEvent();
    const response = await sendOrderReady(event).expect(200);

    expect(response.body).toMatchObject({
      status: DeliveryStatus.SEARCHING_COURIER,
      created: true,
    });

    const delivery = await Delivery.findByPk(response.body.deliveryId);
    expect(delivery.distanceMeters).toBeNull();
    expect(delivery.estimatedMinutes).toBeNull();
    expect(delivery.courierId).toBeNull();
  });

  it('назначает курьера после восстановления картографического сервиса', async () => {
    const assignmentService = require('../src/services/assignmentService');

    mapsService.getRoute.mockRejectedValue(new Error('Maps API недоступен'));
    await createCourier({ latitude: 47.2202, longitude: 38.9211 });

    const created = await sendOrderReady(orderReadyEvent()).expect(200);
    expect(created.body.status).toBe(DeliveryStatus.SEARCHING_COURIER);

    mapsService.getRoute.mockResolvedValue({
      provider: 'mock',
      distanceMeters: 2140,
      durationSeconds: 308,
      geometry: [],
    });
    mapsService.getMatrix.mockResolvedValue({
      provider: 'mock',
      distances: [[150]],
      durations: [[22]],
    });

    const result = await assignmentService.retrySearchingDeliveries();

    expect(result.assigned).toBe(1);
    const delivery = await Delivery.findByPk(created.body.deliveryId);
    expect(delivery.status).toBe(DeliveryStatus.COURIER_ASSIGNED);
    expect(delivery.distanceMeters).toBe(2140);
    expect(delivery.estimatedMinutes).toBe(Math.ceil((22 + 308) / 60));
  });
});

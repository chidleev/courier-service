'use strict';

const courierRepository = require('../repositories/courierRepository');
const { ConflictError, NotFoundError, ValidationError } = require('../domain/errors');
const { CourierStatus } = require('../domain/enums');
const { canCourierTransition } = require('../domain/transitions');

/** Управление учётной записью и доступностью курьера. */
const courierService = {
  /** Профиль курьера по id из JWT. */
  async getProfile(courierId) {
    const courier = await courierRepository.findById(courierId);
    if (!courier) throw new NotFoundError('Курьер не найден');
    return courier;
  },

  /**
   * Смена рабочего статуса. Из BUSY курьер выходит только автоматически
   * после завершения или отмены доставки.
   */
  async changeStatus(courierId, nextStatus) {
    const courier = await courierRepository.findById(courierId);
    if (!courier) throw new NotFoundError('Курьер не найден');

    if (courier.status === nextStatus) {
      return courier;
    }

    if (courier.status === CourierStatus.BUSY) {
      throw new ConflictError(
        'DELIVERY_IN_PROGRESS',
        'Курьер выполняет доставку: изменить статус можно после её завершения или отмены'
      );
    }

    if (nextStatus === CourierStatus.BUSY) {
      throw new ConflictError(
        'STATUS_NOT_ALLOWED',
        'Статус BUSY устанавливается автоматически при назначении доставки'
      );
    }

    if (!canCourierTransition(courier.status, nextStatus)) {
      throw new ConflictError(
        'STATUS_TRANSITION_NOT_ALLOWED',
        `Переход ${courier.status} → ${nextStatus} недопустим`
      );
    }

    courier.status = nextStatus;
    await courier.save();
    return courier;
  },

  /** Сохраняет последние координаты курьера вместе со временем обновления. */
  async updateLocation(courierId, { latitude, longitude }) {
    if (typeof latitude !== 'number' || typeof longitude !== 'number') {
      throw new ValidationError('Координаты должны быть числами');
    }

    const courier = await courierRepository.findById(courierId);
    if (!courier) throw new NotFoundError('Курьер не найден');

    courier.latitude = latitude;
    courier.longitude = longitude;
    courier.locationUpdatedAt = new Date();
    await courier.save();

    return courier;
  },
};

module.exports = courierService;

'use strict';

/**
 * HTTP-слой профиля курьера. Все методы работают с req.auth.courierId,
 * который заполняет middleware authenticate после проверки JWT.
 * Наружу отдаётся toPublicJSON() – без хеша пароля.
 */
const courierService = require('../services/courierService');
const asyncHandler = require('../utils/asyncHandler');

const courierController = {
  /** GET /couriers/me – профиль текущего курьера. */
  me: asyncHandler(async (req, res) => {
    const courier = await courierService.getProfile(req.auth.courierId);
    res.json(courier.toPublicJSON());
  }),

  /** PATCH /couriers/me/status – выход на смену (AVAILABLE) или её завершение (OFFLINE). */
  changeStatus: asyncHandler(async (req, res) => {
    const courier = await courierService.changeStatus(req.auth.courierId, req.body.status);
    res.json(courier.toPublicJSON());
  }),

  /** PUT /couriers/me/location – сохранить координаты для подбора курьера. */
  updateLocation: asyncHandler(async (req, res) => {
    const courier = await courierService.updateLocation(req.auth.courierId, req.body);
    res.json(courier.toPublicJSON());
  }),
};

module.exports = courierController;

'use strict';

const courierService = require('../services/courierService');
const asyncHandler = require('../utils/asyncHandler');

const courierController = {
  me: asyncHandler(async (req, res) => {
    const courier = await courierService.getProfile(req.auth.courierId);
    res.json(courier.toPublicJSON());
  }),

  changeStatus: asyncHandler(async (req, res) => {
    const courier = await courierService.changeStatus(req.auth.courierId, req.body.status);
    res.json(courier.toPublicJSON());
  }),

  updateLocation: asyncHandler(async (req, res) => {
    const courier = await courierService.updateLocation(req.auth.courierId, req.body);
    res.json(courier.toPublicJSON());
  }),
};

module.exports = courierController;

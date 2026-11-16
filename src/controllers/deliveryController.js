'use strict';

const deliveryService = require('../services/deliveryService');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, buildPage } = require('../utils/pagination');

function sendPage(res, result, pagination) {
  res.json(buildPage(result.items.map((item) => item.toJSON()), result.total, pagination));
}

const deliveryController = {
  listAvailable: asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await deliveryService.listAvailable(pagination);
    sendPage(res, result, pagination);
  }),

  current: asyncHandler(async (req, res) => {
    const delivery = await deliveryService.getCurrentForCourier(req.auth.courierId);
    if (!delivery) {
      return res.status(204).send();
    }
    return res.json(delivery.toJSON());
  }),

  listMine: asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await deliveryService.listForCourier(req.auth.courierId, {
      ...pagination,
      status: req.query.status,
    });
    sendPage(res, result, pagination);
  }),

  getById: asyncHandler(async (req, res) => {
    const delivery = await deliveryService.getForCourier(req.params.id, req.auth.courierId);
    res.json(delivery.toJSON());
  }),

  accept: asyncHandler(async (req, res) => {
    await deliveryService.accept(req.params.id, req.auth.courierId);
    const delivery = await deliveryService.getById(req.params.id);
    res.json(delivery.toJSON());
  }),

  pickup: asyncHandler(async (req, res) => {
    await deliveryService.markPickedUp(req.params.id, req.auth.courierId);
    const delivery = await deliveryService.getById(req.params.id);
    res.json(delivery.toJSON());
  }),

  start: asyncHandler(async (req, res) => {
    await deliveryService.startDelivery(req.params.id, req.auth.courierId);
    const delivery = await deliveryService.getById(req.params.id);
    res.json(delivery.toJSON());
  }),

  complete: asyncHandler(async (req, res) => {
    await deliveryService.complete(req.params.id, req.auth.courierId);
    const delivery = await deliveryService.getById(req.params.id);
    res.json(delivery.toJSON());
  }),

  cancel: asyncHandler(async (req, res) => {
    await deliveryService.cancelByCourier(req.params.id, req.auth.courierId, req.body.reason);
    const delivery = await deliveryService.getById(req.params.id);
    res.json(delivery.toJSON());
  }),
};

module.exports = deliveryController;

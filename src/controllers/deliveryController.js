'use strict';

/**
 * HTTP-слой доставок. Контроллеры тонкие: разбирают параметры, вызывают
 * deliveryService и сериализуют модель через toJSON() (курьер без лишних полей).
 * Доступ и допустимость переходов статусов проверяет сервис, а не контроллер.
 */
const deliveryService = require('../services/deliveryService');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, buildPage } = require('../utils/pagination');

/** Единый формат страницы: { items, total, limit, offset, hasMore }. */
function sendPage(res, result, pagination) {
  res.json(buildPage(result.items.map((item) => item.toJSON()), result.total, pagination));
}

const deliveryController = {
  /** GET /deliveries/available – доставки, ожидающие курьера. */
  listAvailable: asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await deliveryService.listAvailable(pagination);
    sendPage(res, result, pagination);
  }),

  /** GET /deliveries/current – активная доставка курьера или 204. */
  current: asyncHandler(async (req, res) => {
    const delivery = await deliveryService.getCurrentForCourier(req.auth.courierId);
    if (!delivery) {
      return res.status(204).send();
    }
    return res.json(delivery.toJSON());
  }),

  /** GET /deliveries – история доставок курьера с фильтром по статусу. */
  listMine: asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await deliveryService.listForCourier(req.auth.courierId, {
      ...pagination,
      status: req.query.status,
    });
    sendPage(res, result, pagination);
  }),

  /** GET /deliveries/:id – доставка, доступная или назначенная этому курьеру. */
  getById: asyncHandler(async (req, res) => {
    const delivery = await deliveryService.getForCourier(req.params.id, req.auth.courierId);
    res.json(delivery.toJSON());
  }),

  /** POST /deliveries/:id/accept – подтвердить принятие назначенной доставки. */
  accept: asyncHandler(async (req, res) => {
    await deliveryService.accept(req.params.id, req.auth.courierId);
    const delivery = await deliveryService.getById(req.params.id);
    res.json(delivery.toJSON());
  }),

  /** POST /deliveries/:id/pickup – подтвердить получение заказа в ресторане. */
  pickup: asyncHandler(async (req, res) => {
    await deliveryService.markPickedUp(req.params.id, req.auth.courierId);
    const delivery = await deliveryService.getById(req.params.id);
    res.json(delivery.toJSON());
  }),

  /** POST /deliveries/:id/start – начать движение к клиенту. */
  start: asyncHandler(async (req, res) => {
    await deliveryService.startDelivery(req.params.id, req.auth.courierId);
    const delivery = await deliveryService.getById(req.params.id);
    res.json(delivery.toJSON());
  }),

  /** POST /deliveries/:id/complete – завершить доставку и освободить курьера. */
  complete: asyncHandler(async (req, res) => {
    await deliveryService.complete(req.params.id, req.auth.courierId);
    const delivery = await deliveryService.getById(req.params.id);
    res.json(delivery.toJSON());
  }),

  /** POST /deliveries/:id/cancel – отменить доставку с причиной. */
  cancel: asyncHandler(async (req, res) => {
    await deliveryService.cancelByCourier(req.params.id, req.auth.courierId, req.body.reason);
    const delivery = await deliveryService.getById(req.params.id);
    res.json(delivery.toJSON());
  }),
};

module.exports = deliveryController;

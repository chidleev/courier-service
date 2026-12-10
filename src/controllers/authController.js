'use strict';

/**
 * HTTP-слой аутентификации. Контроллеры только вызывают сервис и формируют
 * ответ; пароли, JWT и проверки уникальности телефона находятся в authService.
 */
const authService = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');

const authController = {
  /** POST /auth/register – создать курьера и сразу выдать JWT (201). */
  register: asyncHandler(async (req, res) => {
    const result = await authService.register(req.body);
    res.status(201).json(result);
  }),

  /** POST /auth/login – проверить телефон и пароль, выдать JWT (200). */
  login: asyncHandler(async (req, res) => {
    const result = await authService.login(req.body);
    res.status(200).json(result);
  }),
};

module.exports = authController;

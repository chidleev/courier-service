'use strict';

/**
 * Регистрация и вход курьера: нормализация телефона, проверка уникальности,
 * хеширование пароля bcrypt и выдача JWT. Пароль в открытом виде нигде
 * не сохраняется и не логируется.
 */
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const config = require('../config');
const courierRepository = require('../repositories/courierRepository');
const { ConflictError, UnauthorizedError } = require('../domain/errors');
const { CourierStatus } = require('../domain/enums');

/** Приводит телефон к виду +79001234567. */
function normalizePhone(phone) {
  const trimmed = String(phone).trim().replace(/[\s()-]/g, '');
  return trimmed.startsWith('+') ? trimmed : `+${trimmed}`;
}

/** Подписывает JWT курьера: sub – id, role – courier, name – для интерфейса. */
function signToken(courier) {
  return jwt.sign(
    {
      sub: courier.id,
      role: 'courier',
      name: courier.name,
    },
    config.auth.jwtSecret,
    { expiresIn: config.auth.jwtExpiresIn, issuer: 'courier-service' }
  );
}

/** Единый ответ register/login: карточка курьера без хеша пароля + JWT. */
function buildAuthResponse(courier) {
  return {
    courier: courier.toPublicJSON(),
    token: signToken(courier),
    tokenType: 'Bearer',
    expiresIn: config.auth.jwtExpiresIn,
  };
}

const authService = {
  normalizePhone,

  /** Регистрирует курьера: проверяет уникальность телефона и хеширует пароль. */
  async register({ name, phone, password }) {
    const normalizedPhone = normalizePhone(phone);

    const existing = await courierRepository.findByPhone(normalizedPhone);
    if (existing) {
      throw new ConflictError('PHONE_ALREADY_REGISTERED', 'Курьер с таким телефоном уже зарегистрирован');
    }

    const passwordHash = await bcrypt.hash(password, config.auth.bcryptRounds);
    const courier = await courierRepository.create({
      name: name.trim(),
      phone: normalizedPhone,
      passwordHash,
      status: CourierStatus.OFFLINE,
    });

    return buildAuthResponse(courier);
  },

  /** Проверяет телефон и пароль; при ошибке возвращает одинаковый 401. */
  async login({ phone, password }) {
    const courier = await courierRepository.findByPhone(normalizePhone(phone));
    if (!courier) {
      throw new UnauthorizedError('Неверный телефон или пароль');
    }

    const passwordMatches = await bcrypt.compare(password, courier.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedError('Неверный телефон или пароль');
    }

    return buildAuthResponse(courier);
  },
};

module.exports = authService;

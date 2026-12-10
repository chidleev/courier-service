'use strict';

/**
 * Демонстрационные курьеры для локального стенда. Пароль хешируется,
 * findOrCreate позволяет запускать сид повторно без ошибки уникальности.
 */
const bcrypt = require('bcryptjs');
const { Courier } = require('../models');
const { CourierStatus } = require('../../domain/enums');

const DEMO_PASSWORD = process.env.DEMO_COURIER_PASSWORD || 'Courier123!';

const DEMO_COURIERS = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Иван Петров',
    phone: '+79001000001',
    latitude: 47.215,
    longitude: 38.925,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Анна Смирнова',
    phone: '+79001000002',
    latitude: 47.228,
    longitude: 38.91,
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Сергей Кузнецов',
    phone: '+79001000003',
    latitude: 47.2005,
    longitude: 38.942,
  },
];

module.exports = {
  async up() {
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const now = new Date();

    for (const courier of DEMO_COURIERS) {
      await Courier.findOrCreate({
        where: { phone: courier.phone },
        defaults: {
          ...courier,
          passwordHash,
          status: CourierStatus.AVAILABLE,
          locationUpdatedAt: now,
        },
      });
    }
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('couriers', {
      phone: { [Sequelize.Op.in]: DEMO_COURIERS.map((item) => item.phone) },
    });
  },
};

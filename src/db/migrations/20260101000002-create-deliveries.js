'use strict';

/** Таблица deliveries: доставки, маршрут, назначенный курьер и этапы выполнения. */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('deliveries', {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false,
      },
      order_id: {
        type: Sequelize.UUID,
        allowNull: false,
        unique: true,
      },
      courier_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'couriers', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      pickup_address: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      pickup_latitude: {
        type: Sequelize.DECIMAL(9, 6),
        allowNull: true,
      },
      pickup_longitude: {
        type: Sequelize.DECIMAL(9, 6),
        allowNull: true,
      },
      delivery_address: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      delivery_latitude: {
        type: Sequelize.DECIMAL(9, 6),
        allowNull: false,
      },
      delivery_longitude: {
        type: Sequelize.DECIMAL(9, 6),
        allowNull: false,
      },
      distance_meters: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      courier_to_pickup_meters: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      estimated_minutes: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      route_duration_seconds: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      route_geometry: {
        type: Sequelize.JSON,
        allowNull: true,
      },
      route_provider: {
        type: Sequelize.STRING(20),
        allowNull: true,
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'SEARCHING_COURIER',
      },
      cancel_reason: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },
      search_deadline_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      assigned_at: { type: Sequelize.DATE, allowNull: true },
      accepted_at: { type: Sequelize.DATE, allowNull: true },
      picked_up_at: { type: Sequelize.DATE, allowNull: true },
      started_at: { type: Sequelize.DATE, allowNull: true },
      completed_at: { type: Sequelize.DATE, allowNull: true },
      cancelled_at: { type: Sequelize.DATE, allowNull: true },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
    });

    await queryInterface.addIndex('deliveries', ['status'], { name: 'deliveries_status_idx' });
    await queryInterface.addIndex('deliveries', ['courier_id'], { name: 'deliveries_courier_idx' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('deliveries');
  },
};

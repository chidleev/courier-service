'use strict';

/** Таблица processed_events: защита от повторной обработки входящих webhook. */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('processed_events', {
      event_id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false,
      },
      event_type: {
        type: Sequelize.STRING(40),
        allowNull: false,
      },
      order_id: {
        type: Sequelize.UUID,
        allowNull: true,
      },
      processed_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
    });

    await queryInterface.addIndex('processed_events', ['order_id'], {
      name: 'processed_events_order_idx',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('processed_events');
  },
};

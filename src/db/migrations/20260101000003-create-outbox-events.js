'use strict';

/** Таблица outbox_events: журнал исходящих webhook-событий (шаблон Transactional Outbox). */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('outbox_events', {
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
        allowNull: false,
      },
      delivery_id: {
        type: Sequelize.UUID,
        allowNull: false,
      },
      payload: {
        type: Sequelize.JSON,
        allowNull: false,
      },
      status: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'PENDING',
      },
      attempts: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      next_retry_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      sent_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      last_error: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
    });

    await queryInterface.addIndex('outbox_events', ['status'], { name: 'outbox_status_idx' });
    await queryInterface.addIndex('outbox_events', ['next_retry_at'], {
      name: 'outbox_next_retry_idx',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('outbox_events');
  },
};

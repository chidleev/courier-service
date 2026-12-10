'use strict';

const { ProcessedEvent } = require('../db/models');

/** Учёт уже обработанных входящих webhook-событий. */
const processedEventRepository = {
  findById(eventId, options = {}) {
    return ProcessedEvent.findByPk(eventId, options);
  },

  create(data, options = {}) {
    return ProcessedEvent.create(data, options);
  },

  /** Быстрая проверка, обрабатывалось ли событие раньше. */
  async exists(eventId) {
    const found = await ProcessedEvent.findByPk(eventId);
    return Boolean(found);
  },
};

module.exports = processedEventRepository;

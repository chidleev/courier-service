'use strict';

/**
 * Минималистичный логгер в формате JSON: одна строка – одна запись.
 * Уровень задаётся переменной LOG_LEVEL (в тестах – error, чтобы не засорять вывод).
 */
const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const config = require('../config');

const currentLevel = LEVELS[config.logLevel] !== undefined ? LEVELS[config.logLevel] : LEVELS.info;

function write(level, message, meta) {
  if (LEVELS[level] > currentLevel) return;
  const record = {
    time: new Date().toISOString(),
    level,
    message,
    ...(meta && Object.keys(meta).length ? { meta } : {}),
  };
  const line = JSON.stringify(record);
  if (level === 'error' || level === 'warn') {
    console.error(line);
  } else {
    console.log(line);
  }
}

module.exports = {
  error: (message, meta) => write('error', message, meta),
  warn: (message, meta) => write('warn', message, meta),
  info: (message, meta) => write('info', message, meta),
  debug: (message, meta) => write('debug', message, meta),
};

'use strict';

/**
 * Экспорт OpenAPI-спецификации в docs/openapi.json.
 * Используется для импорта в Postman и для проверки контракта.
 */
const fs = require('fs');
const path = require('path');

const swaggerSpec = require('../src/config/swagger');

const target = path.join(__dirname, '..', 'docs', 'openapi.json');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, `${JSON.stringify(swaggerSpec, null, 2)}\n`, 'utf8');

console.log(`OpenAPI-спецификация сохранена: ${target}`);

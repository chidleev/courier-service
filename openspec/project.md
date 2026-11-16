# Проект: Courier Service

## Назначение

Микросервис Courier Service системы FoodDelivery. Управляет курьерами и доставками:
учётные записи курьеров, рабочий статус и местоположение, создание доставок по событиям
Order Service, подбор ближайшего курьера, маршруты и этапы выполнения доставки.

## Границы

В зоне ответственности:

- курьеры: регистрация, вход, JWT, статусы `OFFLINE`/`AVAILABLE`/`BUSY`, координаты;
- доставки: адреса и координаты, маршрут, назначенный курьер, статусы, причины отмены;
- интеграция: входящие webhook `OrderReady`/`OrderCancelled`, исходящие события
  `CourierAssigned`, `DeliveryPickedUp`, `DeliveryStarted`, `DeliveryCompleted`,
  `DeliveryCancelled`;
- техническая инфраструктура: outbox, processed events, планировщик, health-check.

Вне зоны ответственности:

- Order Service: заказы, состав, стоимость, оплата и возвраты;
- картографический сервис: маршруты рассчитываются внешним API;
- мобильное приложение курьера и клиентский интерфейс;
- аутентификация клиентов и сотрудников ресторана.

## Стек и соглашения

- Node.js 20+, JavaScript (CommonJS), Express 4.
- Sequelize 6, миграции `sequelize-cli`; SQLite локально, PostgreSQL на Serv00.
- Слои: `routes → controllers → services → repositories → models`.
- Валидация входящих данных – Joi, ошибки – единый формат `{ error: { code, message, details?, requestId } }`.
- Идентификаторы – UUID v4, время – ISO 8601 UTC.
- Комментарии и документация – на русском, имена в коде – на английском.
- Секреты – только через переменные окружения, в репозиторий не попадают.

## Внешние контракты

- `POST /api/v1/webhooks/order-ready`, `POST /api/v1/webhooks/order-cancelled`
  с заголовком `X-Service-Token`.
- Исходящие события – HTTP POST на `ORDER_SERVICE_WEBHOOK_URL` с тем же заголовком,
  тело: `{ eventId, eventType, occurredAt, payload }`.
- Картографический сервис – openrouteservice (`/v2/directions`, `/v2/matrix`)
  либо локальный mock-режим.

## Проверка качества

- `npm test` – Jest + Supertest, тесты применяют настоящие миграции.
- `npm run test:coverage` – покрытие.
- Swagger UI `/api-docs`, OpenAPI `docs/openapi.json`.
- Postman-коллекция `postman/CourierService.postman_collection.json`.
- Сквозной сценарий `scripts/demo-scenario.js` с тестовым стендом `tools/mock-order-service.js`.

# Proposal

## Why

В практических работах №1 и №2 спроектированы требования и модель микросервиса Courier Service
системы FoodDelivery, но отсутствует его реализация. Order Service не может передать готовый
заказ в доставку, курьер не может выйти на смену и провести доставку, а события между сервисами
не передаются. Нужен работающий веб-сервис с собственным API, хранением данных и интеграциями.

## What Changes

- Добавляется микросервис Courier Service на Node.js/Express с послойной архитектурой
  (маршруты → контроллеры → сервисы → репозитории → модели Sequelize).
- Реализуется учётная запись курьера: регистрация, вход, JWT, роли, рабочий статус,
  обновление координат.
- Реализуется полный жизненный цикл доставки: создание по событию `OrderReady`, подбор
  ближайшего свободного курьера, принятие, получение заказа, начало и завершение доставки,
  отмена курьером, отмена по `OrderCancelled`, отмена по истечении времени поиска.
- Добавляется интеграция с Order Service через HTTP-webhook с межсервисным токеном,
  шаблоном Transactional Outbox и защитой от повторной обработки (`processed_events`).
- Добавляется клиент картографического сервиса openrouteservice с mock-режимом для
  локальной разработки и корректной деградацией при недоступности.
- Добавляются миграции и сиды Sequelize, поддерживающие SQLite и PostgreSQL без изменения кода.
- Добавляются OpenAPI-документация и Swagger UI, автотесты Jest + Supertest, коллекция Postman,
  тестовый стенд Order Service, скрипты миграции и развёртывания на Serv00.
- Проект переводится на спецификации OpenSpec: фиксируются требования и решения.

## Capabilities

### New Capabilities

- `courier-accounts`: регистрация и вход курьера, JWT-доступ, смена рабочего статуса,
  хранение и обновление местоположения.
- `delivery-lifecycle`: создание доставки по событию OrderReady, подбор и назначение курьера,
  последовательность этапов, отмена доставки и освобождение курьера.
- `service-integration`: межсервисная авторизация, исходящие события через outbox,
  идемпотентность входящих webhook, картографический сервис, документация и health-check.

### Modified Capabilities

Нет: проект создаётся с нуля, существующих спецификаций не изменяем.

## Impact

- Новый код: `src/`, `app.js`, `config/`, `scripts/`, `tools/`, `tests/`.
- Новые зависимости: express, sequelize, sqlite3, pg, jsonwebtoken, bcryptjs, joi, axios,
  swagger-jsdoc, swagger-ui-express, helmet, cors, morgan, express-rate-limit.
- Новые API: `/api/v1/auth`, `/api/v1/couriers`, `/api/v1/deliveries`, `/api/v1/webhooks`,
  `/api/v1/service`, `/health`, `/api-docs`.
- Новые таблицы: `couriers`, `deliveries`, `outbox_events`, `processed_events`.
- Внешние системы: Order Service (webhook), openrouteservice (маршруты и матрица расстояний).
- Инфраструктура: SQLite локально, PostgreSQL и Phusion Passenger на Serv00.

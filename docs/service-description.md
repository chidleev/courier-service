# Courier Service: описание веб-сервиса

## 1. Название и назначение

**Courier Service** – микросервис системы **FoodDelivery**, отвечающий за курьеров и
фактическое выполнение доставки. Сервис регистрирует курьеров, хранит их рабочий статус
и последние координаты, создаёт доставки по событиям Order Service, подбирает ближайшего
свободного курьера, рассчитывает маршрут и фиксирует этапы выполнения заказа.

Сервис не хранит состав, стоимость и оплату заказа: эти данные остаются в Order Service.
Связь между сервисами построена на HTTP-webhook и шаблоне Transactional Outbox.

## 2. Решаемая задача и целевая аудитория

Задача сервиса – отделить логистику от оформления заказа. Order Service сообщает, что
заказ готов, а Courier Service самостоятельно решает, кто из курьеров его повезёт, сколько
времени займёт дорога и на каком этапе находится доставка.

Целевая аудитория:

- **курьеры** – получают JWT, выходят на смену, передают координаты и выполняют этапы
  доставки через мобильное приложение;
- **разработчики Order Service** – отправляют события `OrderReady` и `OrderCancelled`
  и принимают исходящие события о назначении курьера и ходе доставки;
- **администраторы и служба поддержки** – используют служебные маршруты для просмотра
  доставок, статистики курьеров и журнала outbox;
- **разработчики и сопровождающие** – работают со Swagger UI, OpenAPI-спецификацией,
  README и инструкцией по развёртыванию.

## 3. Основные функции

| Функция | Что делает сервис |
| --- | --- |
| Регистрация курьера | Создаёт учётную запись со статусом `OFFLINE`, хеширует пароль и возвращает JWT |
| Вход курьера | Проверяет телефон и пароль, возвращает JWT и карточку курьера |
| Профиль курьера | Показывает имя, телефон, статус, координаты и время их обновления |
| Рабочий статус | Переводит курьера в `AVAILABLE` или `OFFLINE`; `BUSY` выставляется автоматически |
| Местоположение | Сохраняет широту и долготу для подбора ближайшего курьера |
| Создание доставки | По событию `OrderReady` создаёт доставку, проверяет уникальность заказа и идемпотентность события |
| Подбор курьера | Выбирает ближайшего свободного курьера в допустимом радиусе и переводит его в `BUSY` |
| Маршрут | Рассчитывает расстояние, время и геометрию маршрута через openrouteservice или mock-режим |
| Этапы доставки | Принятие, получение заказа, начало движения и завершение с проверкой допустимых переходов |
| Отмена | Отменяет доставку по команде курьера, Order Service или по истечении времени поиска |
| Исходящие события | Сохраняет события в outbox и отправляет их в Order Service с повторными попытками |
| Защита от повторов | Таблица `processed_events` не позволяет повторно создать доставку по тому же событию |
| Документация | Отдаёт Swagger UI, OpenAPI-спецификацию и health-check |

Каждое действие курьера проверяет, что доставка назначена именно ему. Попытка управлять
чужой доставкой возвращает `403`, нарушение порядка этапов – `409`.

## 4. Архитектурные особенности

### 4.1. Технологии

| Компонент | Технология | Назначение |
| --- | --- | --- |
| Среда выполнения | Node.js 20+ | Запуск сервиса, JavaScript CommonJS |
| Веб-фреймворк | Express 4 | HTTP-маршрутизация и промежуточные обработчики |
| ORM | Sequelize 6 | Модели, миграции, транзакции и блокировки строк |
| База данных | SQLite локально, PostgreSQL в эксплуатации | Хранение курьеров, доставок и событий |
| Аутентификация | jsonwebtoken, bcryptjs | JWT курьера и хеширование паролей |
| Валидация | Joi | Проверка тела, параметров и query-строки |
| HTTP-клиент | axios | Webhook Order Service и openrouteservice |
| Документация | swagger-jsdoc, swagger-ui-express | OpenAPI 3.0 и Swagger UI |
| Тестирование | Jest, Supertest | 53 автоматических теста |
| Хостинг | Serv00, Phusion Passenger | Демонстрационный стенд |

### 4.2. Слои приложения

- `src/routes` и `src/controllers` – HTTP-слой, маршруты и OpenAPI-аннотации;
- `src/services` – бизнес-логика: курьеры, доставки, назначение, webhook, outbox, карты;
- `src/repositories` – запросы к базе и блокировки строк;
- `src/db` – модели, миграции и демонстрационные данные;
- `src/middleware` и `src/validators` – JWT, межсервисный токен, Joi-схемы и ошибки;
- `src/jobs/scheduler.js` – отправка outbox, повторный подбор и таймауты поиска;
- `src/integrations` – клиент Order Service.

### 4.3. Модель данных

| Таблица | Назначение |
| --- | --- |
| `couriers` | Учётные записи курьеров, статус, координаты и время обновления |
| `deliveries` | Доставки: адреса, маршрут, курьер, статус и этапы |
| `outbox_events` | Очередь исходящих webhook-событий и результаты отправки |
| `processed_events` | Идентификаторы обработанных входящих событий |

### 4.4. Интеграции и надёжность

Входящие события Order Service: `OrderReady` и `OrderCancelled`. Они защищены заголовком
`X-Service-Token`. Исходящие события: `CourierAssigned`, `DeliveryPickedUp`,
`DeliveryStarted`, `DeliveryCompleted`, `DeliveryCancelled`.

Фактические адреса обмена:

- Order Service → Courier Service: `POST https://courier-service.dielve.serv00.net/api/v1/webhooks/order-ready`
  и `POST /api/v1/webhooks/order-cancelled`;
- Courier Service → Order Service: `POST https://order-service.mumladze-a13.serv00.net/api/webhooks/courier`
  (задаётся в `ORDER_SERVICE_WEBHOOK_URL`).

Событие сохраняется в `outbox_events` в одной транзакции с изменением доставки. Планировщик
отправляет записи `PENDING` и `FAILED` с экспоненциальной задержкой, а статус `SENT`
ставится только после ответа 2xx. Повторный входящий webhook с тем же `eventId` или
`orderId` не создаёт вторую доставку. При отмене уже завершённой доставки возвращается
`status: "COMPLETED"` и `cancelled: false`.

Картографический сервис абстрагирован: режим `mock` считает расстояние по формуле
гаверсинуса, режим `ors` использует openrouteservice. При недоступности карт доставка
сохраняется в `SEARCHING_COURIER`, а планировщик повторяет расчёт.

## 5. API и документация

Базовый префикс API – `/api/v1`. Интерактивная документация:

- демонстрационный стенд: <https://courier-service.dielve.serv00.net/api-docs>
- локальный запуск: <http://localhost:3000/api-docs>
- OpenAPI-спецификация: <https://courier-service.dielve.serv00.net/api-docs.json>

Авторизация:

- курьер – JWT в заголовке `Authorization: Bearer <token>`;
- Order Service и служебные маршруты – заголовок `X-Service-Token`.

| Группа | Маршруты |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login` |
| Courier | `GET /couriers/me`, `PATCH /couriers/me/status`, `PUT /couriers/me/location` |
| Delivery | `GET /deliveries/available`, `GET /deliveries/current`, `GET /deliveries`, `GET /deliveries/{id}`, `POST /deliveries/{id}/accept`, `POST /deliveries/{id}/pickup`, `POST /deliveries/{id}/start`, `POST /deliveries/{id}/complete`, `POST /deliveries/{id}/cancel` |
| Webhook | `POST /webhooks/order-ready`, `POST /webhooks/order-cancelled` |
| Service | `GET /service/deliveries`, `GET /service/outbox`, `GET /service/couriers/stats` |
| Health | `GET /health` |

Ошибки возвращаются в едином формате:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Некорректные входные данные",
    "details": [{ "field": "phone", "message": "Телефон обязателен" }],
    "requestId": "0f0b0f1e-..."
  }
}
```

## 6. Развёртывание и запуск

### 6.1. Локальный запуск

Требования: Node.js 20 или новее, npm.

```bash
npm ci
cp .env.example .env          # Windows: Copy-Item .env.example .env
npm run db:migrate
npm run db:seed
npm start
```

После запуска:

- API: <http://localhost:3000>
- Swagger UI: <http://localhost:3000/api-docs>
- health-check: <http://localhost:3000/health>

Демонстрационные курьеры: телефоны `+79001000001` … `+79001000003`, пароль
`Courier123!`. Для проверки webhook используется тестовый стенд Order Service;
адрес задаётся переменной `ORDER_SERVICE_WEBHOOK_URL`.

### 6.2. Развёртывание на Serv00

Краткий порядок:

1. Создать сайт типа `nodejs` и базу PostgreSQL в панели Serv00.
2. Установить Node.js 22 и клонировать репозиторий в `public_nodejs`.
3. Заполнить `.env` по образцу `.env.serv00.example`.
4. Выполнить `npm ci --omit=dev` и `npm run db:migrate:prod`.
5. Перезапустить сайт командой `devil www restart <домен>`.

Подробная инструкция: [`docs/deploy-serv00.md`](deploy-serv00.md).

Демонстрационный стенд: <https://courier-service.dielve.serv00.net>.

### 6.3. Основные переменные окружения

| Переменная | Назначение |
| --- | --- |
| `NODE_ENV` | `production` или `development` |
| `PORT` | Порт HTTP-сервера |
| `APP_BASE_URL` | Публичный адрес сервиса |
| `DATABASE_DIALECT` | `sqlite` или `postgres` |
| `DATABASE_URL` | Строка подключения PostgreSQL |
| `JWT_SECRET` | Секрет подписи JWT |
| `SERVICE_TOKEN` | Межсервисный токен Order Service |
| `ORDER_SERVICE_WEBHOOK_URL` | Адрес приёмника исходящих событий |
| `MAPS_PROVIDER` | `mock` или `ors` |
| `SCHEDULER_ENABLED` | Включение фоновых задач |

### 6.4. Проверка

```bash
npm test                  # 53 теста Jest + Supertest
npm run test:coverage     # отчёт о покрытии
```

## 7. Ссылки

- Репозиторий: <https://github.com/chidleev/courier-service>
- Swagger UI: <https://courier-service.dielve.serv00.net/api-docs>
- README: <https://github.com/chidleev/courier-service#readme>
- Инструкция по развёртыванию: <https://github.com/chidleev/courier-service/blob/master/docs/deploy-serv00.md>
- OpenAPI-спецификация: <https://github.com/chidleev/courier-service/blob/master/docs/openapi.json>

# Courier Service

Микросервис **Courier Service** системы **FoodDelivery**. Отвечает за курьеров и доставки:
регистрацию курьеров, их рабочий статус и местоположение, создание доставок по событиям
Order Service, подбор ближайшего свободного курьера, расчёт маршрута и фиксацию этапов
выполнения доставки.

Микросервис реализован по требованиям практических работ №1 и №2: модель предметной области,
контракты внутреннего API, webhook-обмен с Order Service, шаблон Transactional Outbox и
защита от повторной обработки событий.

- Стек: **Node.js 20+**, **JavaScript (CommonJS)**, **Express 4**, **Sequelize 6**
- БД: **SQLite** локально, **PostgreSQL** на хостинге (переключение одной переменной окружения)
- Документация: **OpenAPI 3.0 + Swagger UI** (`/api-docs`)
- Хостинг: **Serv00** (Phusion Passenger)
- Проектная спецификация: **OpenSpec** (`openspec/`)
- Описание сервиса: [`docs/service-description.md`](docs/service-description.md)

## Демонстрационный стенд

- API Courier Service: <https://courier-service.dielve.serv00.net>
- Swagger UI: <https://courier-service.dielve.serv00.net/api-docs>
- Репозиторий: <https://github.com/chidleev/courier-service>

Стенд развёрнут на Serv00: Node.js 22 через Phusion Passenger, PostgreSQL, HTTPS
Let's Encrypt. Клиентское приложение — статические HTML/CSS/JS в
`courier-frontend/`. Инструкция по развёртыванию — в `docs/deploy-serv00.md`.

## Содержание

1. [Быстрый старт](#быстрый-старт)
2. [Структура проекта](#структура-проекта)
3. [Конфигурация](#конфигурация)
4. [API](#api)
5. [Жизненный цикл доставки](#жизненный-цикл-доставки)
6. [Интеграция с Order Service](#интеграция-с-order-service)
7. [Картографический сервис](#картографический-сервис)
8. [Тестирование](#тестирование)
9. [Развёртывание](#развёртывание)
10. [OpenSpec](#openspec)

## Быстрый старт

```bash
# 1. Зависимости
npm ci

# 2. Конфигурация
cp .env.example .env          # Windows: Copy-Item .env.example .env

# 3. Схема БД и демонстрационные курьеры
npm run db:migrate
npm run db:seed

# 4. Запуск API (http://localhost:3000)
npm start
```

Swagger UI: <http://localhost:3000/api-docs>  
Проверка работоспособности: <http://localhost:3000/health>

Демонстрационные курьеры (сид): телефоны `+79001000001` … `+79001000003`,
пароль `Courier123!`, статус `AVAILABLE`, координаты Таганрога.

Для проверки интеграции нужен эмулятор Order Service:

```bash
# в отдельном терминале
npm run mock:order            # http://localhost:4000

# сквозной сценарий без ручных действий
node scripts/demo-scenario.js
```

Тестовый стенд `http://localhost:4000` позволяет отправить `OrderReady` и `OrderCancelled`,
выполнить действия курьера и увидеть журнал полученных webhook-событий.

## Веб-интерфейс курьера

Каталог `courier-frontend/` содержит статическое клиентское приложение для
Courier Service: HTML, CSS и JavaScript без сборки. Экраны: вход, смена,
очередь заказов, карточка доставки с картой, подтверждение этапов и история.

Интерфейс работает только с Courier Service. Заказы в нём не создаются: они
поступают в сервис из внешнего сервиса заказов, после чего курьер видит их
в очереди или получает назначение.

- локальный запуск: `python -m http.server 8080 --directory courier-frontend`
- адрес Courier API задаётся в `courier-frontend/config.js`
- проверка доступности сервиса — по `/health`

## Структура проекта

```text
courier-service/
├── app.js                       # точка входа (Phusion Passenger на Serv00)
├── config/config.js             # конфигурация для sequelize-cli
├── src/
│   ├── app.js                   # сборка Express-приложения (используется в тестах)
│   ├── config/
│   │   ├── index.js             # переменные окружения и значения по умолчанию
│   │   ├── database.js          # экземпляр Sequelize (SQLite / PostgreSQL)
│   │   └── swagger.js           # OpenAPI-спецификация
│   ├── domain/
│   │   ├── enums.js             # CourierStatus, DeliveryStatus, EventType, OutboxStatus
│   │   ├── transitions.js       # разрешённые переходы статусов
│   │   └── errors.js            # прикладные ошибки API
│   ├── db/
│   │   ├── models/              # Courier, Delivery, OutboxEvent, ProcessedEvent
│   │   ├── migrations/          # миграции sequelize-cli
│   │   └── seeders/             # демонстрационные курьеры
│   ├── repositories/            # доступ к данным
│   ├── services/                # бизнес-логика и интеграции
│   │   ├── authService.js
│   │   ├── courierService.js
│   │   ├── deliveryService.js
│   │   ├── assignmentService.js # подбор ближайшего курьера
│   │   ├── webhookService.js    # обработка входящих событий
│   │   ├── outboxService.js     # журнал и повторная отправка событий
│   │   └── mapsService.js       # openrouteservice + mock-режим
│   ├── integrations/
│   │   └── orderServiceClient.js
│   ├── controllers/             # HTTP-слой
│   ├── routes/                  # маршруты и OpenAPI-аннотации
│   ├── middleware/              # авторизация, валидация, ошибки
│   ├── validators/              # Joi-схемы
│   ├── jobs/scheduler.js        # outbox, повторный подбор, таймауты поиска
│   └── utils/
├── courier-frontend/            # клиент курьера: смена, доставки, карта, история
├── tools/mock-order-service.js  # тестовый стенд Order Service
├── scripts/
│   ├── migrate.js               # миграции на хостинге без sequelize-cli
│   ├── export-openapi.js        # экспорт OpenAPI в docs/openapi.json
│   └── demo-scenario.js         # сквозная проверка интеграции
├── tests/                       # Jest + Supertest
├── postman/                     # коллекция и окружение Postman
├── docs/                        # инструкции, OpenAPI, диаграммы PlantUML
│   └── code-guide.md            # карта кода и рецепты типовых доработок
└── openspec/                    # спецификация и изменения (spec-driven development)
```

Если нужно быстро понять, где менять код под новую задачу (добавить поле,
маршрут, статус или событие), начните с [`docs/code-guide.md`](docs/code-guide.md).

Диаграммы для отчёта описаны в `docs/diagrams/*.puml`. Рендер в PNG выполняется
локальным PlantUML (Java + Graphviz):

```powershell
powershell -ExecutionPolicy Bypass -File scripts/render-diagrams.ps1
```

По умолчанию используется каталог `G:\PlantUML Local Render`; путь можно передать
параметром `-PlantUmlHome`.

## Конфигурация

Все параметры задаются в `.env` (см. `.env.example`). В production переменные
`JWT_SECRET` и `SERVICE_TOKEN` обязательны: приложение не запустится со значениями по умолчанию.

| Переменная | Назначение | По умолчанию |
| --- | --- | --- |
| `NODE_ENV` | `development`, `test` или `production` | `development` |
| `PORT` | Порт HTTP-сервера (Passenger передаёт сокет) | `3000` |
| `APP_BASE_URL` | Публичный адрес сервиса | `http://localhost:3000` |
| `LOG_LEVEL` | Уровень логов (`error`/`warn`/`info`/`debug`) | `info` |
| `DATABASE_DIALECT` | `sqlite` или `postgres` | `sqlite` |
| `DATABASE_STORAGE` | Путь к файлу SQLite | `./data/courier.sqlite` |
| `DATABASE_URL` | Строка подключения PostgreSQL | – |
| `DB_LOGGING` | Выводить SQL-запросы в консоль | `false` |
| `JWT_SECRET` | Секрет подписи токенов курьеров | только для dev |
| `JWT_EXPIRES_IN` | Время жизни токена | `12h` |
| `BCRYPT_ROUNDS` | Число раундов хеширования пароля | `10` (в тестах `4`) |
| `SERVICE_TOKEN` | Межсервисный токен Order Service | только для dev |
| `ORDER_SERVICE_WEBHOOK_URL` | Куда отправлять события доставки | `http://localhost:4000/api/webhooks/courier` |
| `ORDER_SERVICE_TIMEOUT_MS` | Таймаут запроса к Order Service | `8000` |
| `OUTBOX_DISPATCH_INTERVAL_MS` | Интервал отправки outbox | `5000` |
| `OUTBOX_MAX_ATTEMPTS` | Максимум попыток отправки события | `10` |
| `OUTBOX_BASE_RETRY_DELAY_MS` | Базовая задержка повтора (экспоненциальная) | `5000` |
| `OUTBOX_MAX_RETRY_DELAY_MS` | Максимальная задержка повтора | `300000` |
| `SCHEDULER_ENABLED` | Включить фоновые задачи | `true` (в тестах `false`) |
| `ASSIGNMENT_INTERVAL_MS` | Интервал повторного подбора курьера | `10000` |
| `SEARCH_TIMEOUT_CHECK_INTERVAL_MS` | Интервал проверки таймаутов поиска | `15000` |
| `SEARCH_TIMEOUT_MS` | Время поиска курьера до отмены | `180000` |
| `COURIER_ASSIGN_MAX_DISTANCE_M` | Максимальное расстояние до курьера | `15000` |
| `MAPS_PROVIDER` | `mock` или `ors` | `mock` |
| `ORS_API_KEY` | Ключ openrouteservice | – |
| `ORS_BASE_URL` | Адрес API openrouteservice | `https://api.openrouteservice.org` |
| `ORS_PROFILE` | Профиль маршрутизации ORS | `driving-car` |
| `ORS_TIMEOUT_MS` | Таймаут запроса к ORS | `8000` |
| `MOCK_ROAD_FACTOR` | Коэффициент дорожной сети в mock-режиме | `1.3` |
| `MOCK_SPEED_KMH` | Средняя скорость в mock-режиме | `25` |
| `RATE_LIMIT_WINDOW_MS` | Окно общего rate limit | `60000` |
| `RATE_LIMIT_MAX` | Лимит запросов на окно | `120` |
| `AUTH_RATE_LIMIT_MAX` | Лимит попыток входа/регистрации на окно | `20` |

## API

Базовый префикс – `/api/v1`. Полная спецификация: `docs/openapi.json` и Swagger UI `/api-docs`.

### Аутентификация (`/auth`)

| Метод | Маршрут | Доступ | Назначение |
| --- | --- | --- | --- |
| POST | `/auth/register` | публичный | Регистрация курьера, возврат JWT |
| POST | `/auth/login` | публичный | Вход по телефону и паролю |

### Курьер (`/couriers`)

| Метод | Маршрут | Доступ | Назначение |
| --- | --- | --- | --- |
| GET | `/couriers/me` | JWT | Профиль курьера |
| PATCH | `/couriers/me/status` | JWT | Выйти на смену (`AVAILABLE`) или завершить (`OFFLINE`) |
| PUT | `/couriers/me/location` | JWT | Обновить координаты |

### Доставки (`/deliveries`)

| Метод | Маршрут | Доступ | Назначение |
| --- | --- | --- | --- |
| GET | `/deliveries/available` | JWT | Доставки, ожидающие курьера |
| GET | `/deliveries/current` | JWT | Текущая активная доставка (или `204`) |
| GET | `/deliveries` | JWT | История доставок курьера, фильтр по статусу |
| GET | `/deliveries/{id}` | JWT | Просмотр доставки |
| POST | `/deliveries/{id}/accept` | JWT | Принять назначенную доставку |
| POST | `/deliveries/{id}/pickup` | JWT | Подтвердить получение заказа |
| POST | `/deliveries/{id}/start` | JWT | Начать доставку |
| POST | `/deliveries/{id}/complete` | JWT | Завершить доставку |
| POST | `/deliveries/{id}/cancel` | JWT | Отменить доставку с причиной |

### Webhook (`/webhooks`)

| Метод | Маршрут | Доступ | Назначение |
| --- | --- | --- | --- |
| POST | `/webhooks/order-ready` | `X-Service-Token` | Создать доставку по готовому заказу |
| POST | `/webhooks/order-cancelled` | `X-Service-Token` | Отменить доставку |

### Служебные (`/service`)

| Метод | Маршрут | Доступ | Назначение |
| --- | --- | --- | --- |
| GET | `/service/deliveries` | `X-Service-Token` | Все доставки (мониторинг) |
| GET | `/service/outbox` | `X-Service-Token` | Журнал исходящих событий |
| GET | `/service/couriers/stats` | `X-Service-Token` | Количество курьеров по статусам |

Формат ошибок единый:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Некорректные входные данные",
    "details": [{ "field": "phone", "message": "Телефон обязателен" }],
    "requestId": "0f0b0f1e-…"
  }
}
```

## Жизненный цикл доставки

```text
SEARCHING_COURIER → COURIER_ASSIGNED → PICKED_UP → DELIVERING → COMPLETED
        │                  │               │            │
        └──────────────────┴───────────────┴────────────┴──→ CANCELLED
```

- `COMPLETED` и `CANCELLED` – конечные состояния.
- Пропустить этап нельзя: например, `/start` до `/pickup` возвращает `409`.
- При назначении курьер переходит в `BUSY`, после завершения или отмены – в `AVAILABLE`.
- Если курьер не найден за `SEARCH_TIMEOUT_MS`, доставка отменяется планировщиком.

## Интеграция с Order Service

Сервисы обмениваются событиями в едином конверте `{ eventId, eventType, occurredAt, payload }`
и используют заголовок `X-Service-Token`. Входящие и служебные запросы дополнительно
принимают `X-Request-Id`; сервис возвращает его в ответе.

| Направление | Адрес / событие |
| --- | --- |
| Order Service → Courier Service | `POST https://courier-service.dielve.serv00.net/api/v1/webhooks/order-ready` |
| Order Service → Courier Service | `POST https://courier-service.dielve.serv00.net/api/v1/webhooks/order-cancelled` |
| Courier Service → Order Service | `POST https://order-service.mumladze-a13.serv00.net/api/webhooks/courier` |

Партнёрский Order Service: <https://order-service.mumladze-a13.serv00.net>, Swagger UI —
`/api-docs`. URL приёмника обратных событий задаётся в `ORDER_SERVICE_WEBHOOK_URL`.

Входящие события: `OrderReady`, `OrderCancelled`.
Исходящие события: `CourierAssigned`, `DeliveryPickedUp`, `DeliveryStarted`,
`DeliveryCompleted`, `DeliveryCancelled` (HTTP-webhook, заголовок `X-Service-Token`).

Жизненный цикл на стороне Order Service:

- заказ переходит в `READY` → отправляется `OrderReady`, заказ становится
  `DELIVERY_REQUESTED`;
- `CourierAssigned` переводит заказ в `DELIVERING`;
- `DeliveryCompleted` переводит заказ в `DELIVERED`;
- клиентская отмена оплаченного заказа отправляет `OrderCancelled`; Courier Service
  отменяет доставку и освобождает курьера.

Идемпотентность и надёжность:

- **outbox_events** – событие сохраняется в одной транзакции с изменением доставки.
  Планировщик отправляет записи `PENDING`/`FAILED` с экспоненциальной задержкой;
  статус `SENT` ставится только после ответа 2xx. Повтор использует тот же `eventId`.
- **processed_events** – идентификатор входящего события. Повторный webhook с тем же
  `eventId` или `orderId` не создаёт вторую доставку и не меняет состояние повторно.
- Отмена по команде Order Service не порождает обратное событие `DeliveryCancelled`,
  чтобы не дублировать команду.
- Если доставка уже `COMPLETED`, ответ на `OrderCancelled` содержит
  `status: "COMPLETED"` и `cancelled: false`.

## Картографический сервис

`MAPS_PROVIDER=mock` – локальный расчёт по формуле гаверсинуса с коэффициентом
дорожной сети 1,3 и средней скоростью 25 км/ч. Режим по умолчанию, не требует ключа.

`MAPS_PROVIDER=ors` – openrouteservice: `/v2/directions` для маршрута и `/v2/matrix`
для сравнения расстояний от свободных курьеров до ресторана. Требует `ORS_API_KEY`.

Если картографический сервис недоступен, доставка сохраняется в `SEARCHING_COURIER`,
планировщик повторяет расчёт и подбор курьера; новая доставка не создаётся.

## Тестирование

```bash
npm test                  # 53 теста, Jest + Supertest
npm run test:coverage     # отчёт о покрытии
```

Тесты проверяют миграции, авторизацию, переходы статусов, идемпотентность webhook,
работу outbox, недоступность картографического сервиса и таймауты поиска курьера.
Для интеграционной проверки вручную: `postman/CourierService.postman_collection.json`.

## Развёртывание

Локально – команды из раздела «Быстрый старт».
На Serv00 – пошаговая инструкция: [`docs/deploy-serv00.md`](docs/deploy-serv00.md).

- API: `https://<домен>` (заполняется после развёртывания)
- Документация: `https://<домен>/api-docs`
- Исходный код: `<ссылка на GitHub>`

## OpenSpec

Проект использует spec-driven development: требования и решения описаны в `openspec/`.

```bash
openspec list              # активные изменения
openspec validate --all    # проверка спецификаций
```

- `openspec/project.md` – контекст проекта и соглашения.
- `openspec/specs/` – актуальные требования.
- `openspec/changes/` – предложения изменений (proposal, design, tasks, delta-specs).

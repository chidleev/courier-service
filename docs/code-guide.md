# Навигация по коду и типовые доработки

Практическая шпаргалка: где что лежит, как проходит запрос и какие файлы
нужно менять при типовых изменениях. Подробное описание сервиса –
в [`service-description.md`](service-description.md), API – в Swagger UI `/api-docs`.

## 1. Слои и направление вызова

```text
HTTP-запрос
  → src/routes/*.js          маршрут, middleware, OpenAPI-аннотация
  → src/middleware/*.js      JWT / X-Service-Token, Joi-валидация, requestId
  → src/controllers/*.js     разбор req, вызов сервиса, ответ JSON
  → src/services/*.js        бизнес-логика, транзакции, события
  → src/repositories/*.js    запросы Sequelize и блокировки строк
  → src/db/models/*.js       описание таблиц и связей
  → БД (SQLite локально / PostgreSQL на хостинге)
```

Правило: контроллер не работает с БД напрямую, а сервис не знает о `req`/`res`.
Если задача про JSON и HTTP-коды – это контроллер и маршрут. Если про правила
и состояние – это сервис. Если про выборку или блокировку – репозиторий.

## 2. Карта файлов

| Что нужно | Где смотреть |
| --- | --- |
| Точка входа для хостинга | `app.js` (подключение к БД, запуск, graceful shutdown) |
| Сборка Express и middleware | `src/app.js` |
| Переменные окружения | `src/config/index.js`, `.env.example` |
| Подключение Sequelize | `src/config/database.js` |
| Конфигурация sequelize-cli | `config/config.js`, `.sequelizerc` |
| Статусы и типы событий | `src/domain/enums.js` |
| Разрешённые переходы статусов | `src/domain/transitions.js` |
| Прикладные ошибки API | `src/domain/errors.js` |
| Таблицы и поля | `src/db/models/`, `src/db/migrations/` |
| Демо-курьеры | `src/db/seeders/` |
| Бизнес-логика доставки | `src/services/deliveryService.js` |
| Подбор курьера и маршрут | `src/services/assignmentService.js`, `src/services/mapsService.js` |
| Входящие webhook | `src/services/webhookService.js`, `src/validators/webhookValidators.js` |
| Исходящие события и повторы | `src/services/outboxService.js`, `src/integrations/orderServiceClient.js` |
| Фоновые задачи | `src/jobs/scheduler.js` |
| HTTP-маршруты и OpenAPI | `src/routes/*.js` |
| Joi-схемы | `src/validators/*.js` |
| Тесты | `tests/*.test.js`, `tests/helpers/` |
| Клиент курьера | `courier-frontend/js/` |
| Стенд Order Service | `tools/mock-order-service.js` |

## 3. Две независимые авторизации

- **Курьер** – JWT в `Authorization: Bearer <token>`. Токен выдаёт
  `authService`, проверяет `middleware/authenticate.authenticate`, id курьера
  попадает в `req.auth.courierId`. Используется в `/auth`, `/couriers`, `/deliveries`.
- **Order Service** – статический токен в `X-Service-Token`. Проверяет
  `middleware/authenticate.requireServiceToken`. Используется в `/webhooks`
  и `/service`.

Не путайте: webhook-и не используют JWT курьера, а служебные маршруты не
используют JWT вообще.

## 4. Жизненный цикл доставки

```text
SEARCHING_COURIER → COURIER_ASSIGNED → PICKED_UP → DELIVERING → COMPLETED
        │                  │               │            │
        └──────────────────┴───────────────┴────────────┴──→ CANCELLED
```

- Переходы разрешает `src/domain/transitions.js`; нарушение даёт `409`.
- `accept` не меняет статус, а только фиксирует `acceptedAt`.
- При назначении курьер становится `BUSY`, при завершении/отмене – `AVAILABLE`.
- `COMPLETED` и `CANCELLED` – конечные состояния.
- Если курьер не найден за `SEARCH_TIMEOUT_MS`, планировщик отменяет доставку.

## 5. Типовые задачи на доработку

### 5.1. Добавить поле в доставку

Например, `comment` или `clientPhone`.

1. Миграция: новый файл в `src/db/migrations/` с `addColumn('deliveries', ...)`.
2. Модель: поле в `src/db/models/delivery.js` (не забыть `field` в snake_case,
   если имя составное).
3. Приём данных: `src/validators/webhookValidators.js` (если поле приходит
   в `OrderReady`) и `webhookService.buildDeliveryAttributes`.
4. Изменение/выдача: соответствующий метод `deliveryService`, при необходимости
   Joi-схема и контроллер.
5. OpenAPI: схема `Delivery` в `src/config/swagger.js`.
6. Клиент: `courier-frontend/js/screens/delivery.js` (таблица данных).
7. Тесты: `tests/delivery.test.js` или `tests/webhook.test.js`.
8. Документация: `README.md`, `docs/service-description.md`.

### 5.2. Добавить HTTP-маршрут

1. Joi-схема в `src/validators/` (если есть тело/параметры).
2. Метод в `src/services/` – вся бизнес-логика и проверки.
3. Метод в `src/controllers/` – вызвать сервис и вернуть JSON.
4. Маршрут в `src/routes/` с `@openapi`-аннотацией.
5. Тест в `tests/`.
6. `npm run swagger:export` – обновить `docs/openapi.json`.

### 5.3. Добавить или изменить статус

1. `src/domain/enums.js` – новое значение.
2. `src/domain/transitions.js` – откуда и куда можно переходить.
3. Joi-схемы в `src/validators/` – списки допустимых статусов.
4. `courier-frontend/js/ui.js` – подпись и цвет в `STATUS_META`
   (а для курьера – `COURIER_META`).
5. OpenAPI-схемы и документация.
6. Тесты переходов в `tests/delivery.test.js`.

Статус хранится строкой, поэтому отдельная миграция обычно не нужна.
Но если меняется набор значений в существующей БД – проверьте старые записи.

### 5.4. Изменить подбор курьера

- Алгоритм и радиус: `src/services/assignmentService.js`
  (`assignNearestCourier`, `calculateRoute`).
- Параметры: `src/config/index.js` → `scheduler.assignMaxDistanceMeters`,
  `maps.mockRoadFactor`, `maps.mockSpeedKmh`.
- Периодичность повторных попыток: `src/jobs/scheduler.js` и
  `ASSIGNMENT_INTERVAL_MS`.
- Тесты: `tests/assignment.test.js`, `tests/maps.test.js`.

Назначение выполняется в транзакции с блокировкой строк доставки и курьера –
если меняете логику, сохраняйте эту защиту от двойного назначения.

### 5.5. Добавить исходящее событие

1. `src/domain/enums.js` → `EventType`.
2. В нужном методе сервиса внутри транзакции:
   `outboxService.buildEvent(...)` + `outboxService.enqueue(event, { transaction })`.
3. Событие уйдёт в Order Service через `outboxService.dispatchPending()`
   и `orderServiceClient.sendEvent()`.
4. Обновите контракт в `README.md`, `docs/service-description.md`, тесты outbox.

Не отправляйте HTTP-запрос прямо из бизнес-метода: событие обязано сохраняться
в той же транзакции, что и изменение доставки.

### 5.6. Добавить входящее событие

1. Схема в `src/validators/webhookValidators.js`.
2. Маршрут в `src/routes/webhookRoutes.js` + контроллер.
3. Обработка в `src/services/webhookService.js` с проверкой `processed_events`.
4. Тесты идемпотентности в `tests/webhook.test.js`.
5. OpenAPI-схема события в `src/config/swagger.js`.

Повторная доставка события не должна создавать вторую доставку и не должна
повторно менять состояние. Для этого используется `processed_events`.

## 6. Быстрый поиск по симптому

| Симптом | Файл |
| --- | --- |
| 401 на запросе курьера | `src/middleware/authenticate.js`, `src/services/authService.js` |
| 403 на webhook | `X-Service-Token`, `src/middleware/authenticate.js` |
| 409 «переход недопустим» | `src/domain/transitions.js`, `src/services/deliveryService.js` |
| Доставка не назначается | `src/services/assignmentService.js`, координаты курьера |
| Доставка висит в `SEARCHING_COURIER` | нет курьеров в радиусе или карты недоступны |
| Событие не уходит в Order Service | `src/services/outboxService.js`, `/api/v1/service/outbox` |
| Ошибка валидации | `src/validators/*`, `src/middleware/validate.js` |
| Неверная страница/поле на клиенте | `courier-frontend/js/screens/*`, `courier-frontend/js/ui.js` |

## 7. Проверка после изменений

```bash
npm test                  # все тесты, включая миграции
npm run test:coverage     # покрытие
npm run swagger:export    # обновить docs/openapi.json
npm run db:reset          # локально: откатить, накатить миграции и сиды
node scripts/demo-scenario.js   # сквозной сценарий с mock:order
```

Перед сдачей полезно поднять сервис и пройти Swagger UI: `/api-docs`.
Если менялся фронтенд – откройте `courier-frontend/index.html?courierApi=http://localhost:3000`
через локальный HTTP-сервер.

## 8. Подводные камни

- **Не редактируйте `docs/openapi.json` вручную** – он генерируется из
  `@openapi`-аннотаций маршрутов командой `npm run swagger:export`.
- **DECIMAL в SQLite/PostgreSQL возвращается строкой**, поэтому в моделях
  `delivery.js` и `courier.js` есть getters, приводящие координаты к `Number`.
- **Транзакции и блокировки**: действия курьера и назначение используют
  `findByIdForUpdate`; не заменяйте их на обычный `findByPk`, иначе возможны
  двойные назначения и гонки.
- **Идемпотентность**: `processed_events.event_id` – первичный ключ. Повторный
  webhook должен возвращать `duplicate: true`, а не создавать запись заново.
- **Отмена по OrderCancelled** не порождает обратное событие `DeliveryCancelled`:
  инициатор уже знает результат, дублировать команду не нужно.
- **Кэш фронтенда**: модули импортируются с `?v=4`. Если браузер упорно
  показывает старый JS после правок, увеличьте версию в `index.html` и импортах.
- **Тестовая БД** создаётся миграциями, а не `sync({ force: true })`: если
  добавили поле, обязательно добавьте миграцию, иначе тесты его не увидят.
- **`SCHEDULER_ENABLED=false` в тестах**: фоновые задачи не запускаются сами,
  их вызывают вручную из тестов.

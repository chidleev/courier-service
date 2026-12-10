'use strict';

/**
 * Сборка OpenAPI-спецификации: базовые схемы и теги задаются здесь,
 * а пути и операции описываются @openapi-аннотациями в src/routes/*.js.
 * Готовый JSON отдаётся по /api-docs.json и экспортируется npm run swagger:export.
 */
const path = require('path');
const swaggerJsdoc = require('swagger-jsdoc');

const packageJson = require('../../package.json');

const options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Courier Service API',
      version: packageJson.version,
      description: [
        'Микросервис Courier Service системы FoodDelivery.',
        '',
        'Сервис управляет курьерами и доставками: регистрирует курьеров, хранит их статус',
        'и местоположение, создаёт доставки по webhook-запросам Order Service, подбирает',
        'ближайшего свободного курьера, рассчитывает маршрут через картографический сервис',
        'и фиксирует этапы выполнения доставки.',
        '',
        'Авторизация курьера – JWT (кнопка Authorize, схема bearerAuth).',
        'Webhook-запросы Order Service защищены межсервисным токеном (X-Service-Token).',
        '',
        'Целевая аудитория: курьеры (мобильное приложение), Order Service (webhook-интеграция),',
        'администраторы и разработчики, сопровождающие сервис.',
        '',
        'Подробное описание сервиса: https://github.com/chidleev/courier-service/blob/master/docs/service-description.md',
      ].join('\n'),
    },
    externalDocs: {
      description: 'Описание сервиса, архитектура и инструкция по развёртыванию',
      url: 'https://github.com/chidleev/courier-service/blob/master/docs/service-description.md',
    },
    servers: [
      { url: '/', description: 'Текущий хост' },
      {
        url: 'https://courier-service.dielve.serv00.net',
        description: 'Демонстрационный стенд на Serv00',
      },
      { url: 'http://localhost:3000', description: 'Локальная разработка' },
    ],
    tags: [
      { name: 'Auth', description: 'Регистрация и вход курьера' },
      { name: 'Courier', description: 'Профиль, статус и местоположение курьера' },
      { name: 'Delivery', description: 'Доставки и этапы их выполнения' },
      { name: 'Webhook', description: 'Входящие события Order Service' },
      { name: 'Service', description: 'Служебные методы для отладки и мониторинга' },
      { name: 'Health', description: 'Проверка работоспособности' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'JWT курьера, полученный при регистрации или входе',
        },
        serviceToken: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Service-Token',
          description: 'Межсервисный токен Order Service',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'object',
              properties: {
                code: { type: 'string', description: 'Машиночитаемый код ошибки' },
                message: { type: 'string', description: 'Описание ошибки для пользователя' },
                details: {
                  type: 'array',
                  description: 'Ошибки валидации по полям',
                  items: {
                    type: 'object',
                    properties: {
                      field: { type: 'string' },
                      message: { type: 'string' },
                    },
                  },
                },
                requestId: { type: 'string', format: 'uuid' },
              },
            },
          },
        },
        CourierLocation: {
          type: 'object',
          properties: {
            latitude: { type: 'number', nullable: true, example: 47.215 },
            longitude: { type: 'number', nullable: true, example: 38.925 },
            updatedAt: { type: 'string', format: 'date-time', nullable: true },
          },
        },
        Courier: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            name: { type: 'string', example: 'Иван Петров' },
            phone: { type: 'string', example: '+79001000001' },
            status: {
              type: 'string',
              enum: ['OFFLINE', 'AVAILABLE', 'BUSY'],
              example: 'AVAILABLE',
            },
            location: { $ref: '#/components/schemas/CourierLocation' },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        AuthResponse: {
          type: 'object',
          properties: {
            courier: { $ref: '#/components/schemas/Courier' },
            token: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
            tokenType: { type: 'string', example: 'Bearer' },
            expiresIn: { type: 'string', example: '12h' },
          },
        },
        Delivery: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            orderId: { type: 'string', format: 'uuid' },
            courierId: { type: 'string', format: 'uuid', nullable: true },
            pickupAddress: { type: 'string', example: 'ул. Петровская, 99' },
            pickupLatitude: { type: 'number', nullable: true, example: 47.2201 },
            pickupLongitude: { type: 'number', nullable: true, example: 38.921 },
            deliveryAddress: { type: 'string', example: 'ул. Дзержинского, 165' },
            deliveryLatitude: { type: 'number', example: 47.2043 },
            deliveryLongitude: { type: 'number', example: 38.9321 },
            distanceMeters: { type: 'integer', nullable: true, example: 2140 },
            courierToPickupMeters: { type: 'integer', nullable: true, example: 820 },
            estimatedMinutes: { type: 'integer', nullable: true, example: 8 },
            routeProvider: { type: 'string', nullable: true, example: 'mock' },
            status: {
              type: 'string',
              enum: [
                'SEARCHING_COURIER',
                'COURIER_ASSIGNED',
                'PICKED_UP',
                'DELIVERING',
                'COMPLETED',
                'CANCELLED',
              ],
              example: 'COURIER_ASSIGNED',
            },
            cancelReason: { type: 'string', nullable: true },
            courier: {
              nullable: true,
              type: 'object',
              properties: {
                id: { type: 'string', format: 'uuid' },
                name: { type: 'string' },
                phone: { type: 'string' },
                status: { type: 'string', enum: ['OFFLINE', 'AVAILABLE', 'BUSY'] },
              },
            },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        Page: {
          type: 'object',
          properties: {
            items: { type: 'array', items: {} },
            total: { type: 'integer', example: 12 },
            limit: { type: 'integer', example: 20 },
            offset: { type: 'integer', example: 0 },
            hasMore: { type: 'boolean', example: false },
          },
        },
        WebhookResult: {
          type: 'object',
          properties: {
            orderId: { type: 'string', format: 'uuid' },
            deliveryId: { type: 'string', format: 'uuid', nullable: true },
            status: { type: 'string', nullable: true },
            created: { type: 'boolean' },
            cancelled: { type: 'boolean' },
            duplicate: { type: 'boolean', example: false },
          },
        },
        OrderReadyEvent: {
          type: 'object',
          required: ['eventId', 'eventType', 'occurredAt', 'payload'],
          properties: {
            eventId: { type: 'string', format: 'uuid' },
            eventType: { type: 'string', enum: ['OrderReady'] },
            occurredAt: { type: 'string', format: 'date-time' },
            payload: {
              type: 'object',
              required: [
                'orderId',
                'pickupAddress',
                'pickupLatitude',
                'pickupLongitude',
                'deliveryAddress',
                'deliveryLatitude',
                'deliveryLongitude',
              ],
              properties: {
                orderId: { type: 'string', format: 'uuid' },
                pickupAddress: { type: 'string', example: 'ул. Петровская, 99' },
                pickupLatitude: { type: 'number', example: 47.2201 },
                pickupLongitude: { type: 'number', example: 38.921 },
                deliveryAddress: { type: 'string', example: 'ул. Дзержинского, 165' },
                deliveryLatitude: { type: 'number', example: 47.2043 },
                deliveryLongitude: { type: 'number', example: 38.9321 },
              },
            },
          },
        },
        OrderCancelledEvent: {
          type: 'object',
          required: ['eventId', 'eventType', 'occurredAt', 'payload'],
          properties: {
            eventId: { type: 'string', format: 'uuid' },
            eventType: { type: 'string', enum: ['OrderCancelled'] },
            occurredAt: { type: 'string', format: 'date-time' },
            payload: {
              type: 'object',
              required: ['orderId'],
              properties: {
                orderId: { type: 'string', format: 'uuid' },
                reason: { type: 'string', example: 'Клиент отменил заказ' },
                cancelledAt: { type: 'string', format: 'date-time' },
              },
            },
          },
        },
        OutboxEvent: {
          type: 'object',
          properties: {
            eventId: { type: 'string', format: 'uuid' },
            eventType: {
              type: 'string',
              enum: [
                'CourierAssigned',
                'DeliveryPickedUp',
                'DeliveryStarted',
                'DeliveryCompleted',
                'DeliveryCancelled',
              ],
            },
            orderId: { type: 'string', format: 'uuid' },
            deliveryId: { type: 'string', format: 'uuid' },
            payload: { type: 'object' },
            status: { type: 'string', enum: ['PENDING', 'SENT', 'FAILED'] },
            attempts: { type: 'integer', example: 1 },
            nextRetryAt: { type: 'string', format: 'date-time', nullable: true },
            sentAt: { type: 'string', format: 'date-time', nullable: true },
            lastError: { type: 'string', nullable: true },
          },
        },
      },
      responses: {
        BadRequest: {
          description: 'Некорректные входные данные',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Error' },
              example: {
                error: {
                  code: 'VALIDATION_ERROR',
                  message: 'Некорректные входные данные',
                  details: [{ field: 'phone', message: 'Телефон обязателен' }],
                  requestId: '5f1d3c1e-9b6a-4f2e-8d1a-2c3b4a5d6e7f',
                },
              },
            },
          },
        },
        Unauthorized: {
          description: 'Не передан или недействителен токен',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Error' },
              example: {
                error: {
                  code: 'UNAUTHORIZED',
                  message: 'Не передан заголовок Authorization: Bearer <token>',
                  requestId: '5f1d3c1e-9b6a-4f2e-8d1a-2c3b4a5d6e7f',
                },
              },
            },
          },
        },
        Forbidden: {
          description: 'Действие запрещено',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Error' },
              example: {
                error: {
                  code: 'FORBIDDEN',
                  message: 'Доставка назначена другому курьеру',
                  requestId: '5f1d3c1e-9b6a-4f2e-8d1a-2c3b4a5d6e7f',
                },
              },
            },
          },
        },
        NotFound: {
          description: 'Ресурс не найден',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Error' },
              example: {
                error: {
                  code: 'NOT_FOUND',
                  message: 'Доставка не найдена',
                  requestId: '5f1d3c1e-9b6a-4f2e-8d1a-2c3b4a5d6e7f',
                },
              },
            },
          },
        },
        Conflict: {
          description: 'Конфликт с текущим состоянием',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Error' },
              example: {
                error: {
                  code: 'STATUS_TRANSITION_NOT_ALLOWED',
                  message: 'Переход COURIER_ASSIGNED → DELIVERING недопустим',
                  requestId: '5f1d3c1e-9b6a-4f2e-8d1a-2c3b4a5d6e7f',
                },
              },
            },
          },
        },
        Upstream: {
          description: 'Внешний сервис недоступен',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Error' },
              example: {
                error: {
                  code: 'MAPS_UNAVAILABLE',
                  message: 'Картографический сервис временно недоступен',
                  requestId: '5f1d3c1e-9b6a-4f2e-8d1a-2c3b4a5d6e7f',
                },
              },
            },
          },
        },
      },
    },
  },
  apis: [path.join(__dirname, '..', 'routes', '*.js').replace(/\\/g, '/')],
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;

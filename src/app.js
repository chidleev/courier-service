'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const swaggerUi = require('swagger-ui-express');

const config = require('./config');
const swaggerSpec = require('./config/swagger');
const apiRoutes = require('./routes');
const healthRoutes = require('./routes/healthRoutes');
const requestId = require('./middleware/requestId');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

const app = express();

// За обратным прокси (Passenger на Serv00) нужен доверенный первый прокси,
// иначе rate limit будет видеть один и тот же IP.
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(requestId);
// CSP отключён для Swagger UI, который использует встроенные скрипты и стили.
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false }));

if (!config.isTest) {
  morgan.token('requestId', (req) => req.id);
  app.use(
    morgan(':method :url :status :res[content-length] - :response-time ms [:requestId]', {
      skip: (req) => req.path === '/health',
    })
  );
}

app.use(
  rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Превышено количество запросов. Повторите позже',
      },
    },
  })
);

app.get('/', (req, res) => {
  res.json({
    service: 'courier-service',
    version: require('../package.json').version,
    documentation: `${config.appBaseUrl}/api-docs`,
    health: `${config.appBaseUrl}/health`,
  });
});

app.get('/api-docs.json', (req, res) => {
  res.json(swaggerSpec);
});

app.use(
  '/api-docs',
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    customSiteTitle: 'Courier Service API — документация',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      filter: true,
      tagsSorter: 'alpha',
      operationsSorter: 'alpha',
    },
  })
);

app.use('/health', healthRoutes);
app.use('/api/v1', apiRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;

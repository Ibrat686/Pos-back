import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import mongoose from 'mongoose';
import { Redis } from 'ioredis';
import { createLogger } from '@pos/observability';
import { DB_NAMES } from '@pos/shared';
import { connect as connectRabbit } from '@pos/event-bus';
import authenticatePlugin from './plugins/authenticate';
import ordersRoutes from './routes/orders';
import shiftsRoutes from './routes/shifts';
import { startSalesOutboxWorker } from './workers/outboxWorker';

const log = createLogger({ service: 'sales-service' });

// ── ENV Validation ──────────────────────────────────────────────────────────
const REQUIRED_ENV = ['MONGODB_URI', 'JWT_SECRET', 'RABBITMQ_URL', 'REDIS_URL'];
const missingEnv = REQUIRED_ENV.filter(k => !process.env[k]);
if (missingEnv.length > 0) {
  log.fatal({ missingEnv }, 'Missing required environment variables — aborting');
  process.exit(1);
}

const PORT = parseInt(process.env.SALES_SERVICE_PORT ?? '3003', 10);
const MONGO_URI = process.env.MONGODB_URI!;
const REDIS_URL = process.env.REDIS_URL!;
const RABBITMQ_URL = process.env.RABBITMQ_URL!;

// ── Global Error Handlers ────────────────────────────────────────────────────
process.on('unhandledRejection', reason => {
  log.fatal({ reason }, 'Unhandled promise rejection');
  process.exit(1);
});

process.on('uncaughtException', err => {
  log.fatal({ err }, 'Uncaught exception');
  process.exit(1);
});

async function main() {
  await mongoose.connect(`${MONGO_URI}/${DB_NAMES.SALES}`);
  log.info('MongoDB connected (pos_sales)');

  await connectRabbit(RABBITMQ_URL);
  log.info('RabbitMQ connected');

  const redis = new Redis(REDIS_URL, { maxRetriesPerRequest: null });
  startSalesOutboxWorker(redis);

  const fastify = Fastify({ logger: false });

  await fastify.register(cors, { origin: true });

  // ── Swagger / OpenAPI 3.0 ────────────────────────────────────────────────
  await fastify.register(swagger, {
    openapi: {
      openapi: '3.0.0',
      info: {
        title: 'Sales Service API',
        description: 'Order management, payment processing, refunds and shift management. Requires x-tenant-id header (injected by API Gateway).',
        version: '1.0.0',
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
      security: [{ bearerAuth: [] }],
    },
  });

  await fastify.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: { docExpansion: 'list', deepLinking: false },
    staticCSP: true,
  });

  await fastify.register(authenticatePlugin);

  // ── Health ───────────────────────────────────────────────────────────────
  fastify.get(
    '/health',
    {
      schema: {
        tags: ['System'],
        summary: 'Health check',
        security: [],
        response: {
          200: {
            type: 'object',
            properties: {
              status: { type: 'string'},
              service: { type: 'string' },
            },
          },
        },
      },
    },
    async () => ({ status: 'ok', service: 'sales-service' }),
  );

  await fastify.register(ordersRoutes, { prefix: '/orders' });
  await fastify.register(shiftsRoutes, { prefix: '/shifts' });

  await fastify.listen({ port: PORT, host: '0.0.0.0' });
  log.info({ port: PORT }, 'Sales service started');
}

main().catch(err => {
  log.error({ err }, 'Failed to start sales-service');
  process.exit(1);
});

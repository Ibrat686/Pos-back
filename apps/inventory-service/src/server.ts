import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import mongoose from 'mongoose';
import { createLogger } from '@pos/observability';
import { DB_NAMES } from '@pos/shared';
import { connect as connectRabbit, setupTopology } from '@pos/event-bus';
import authenticatePlugin from './plugins/authenticate';
import productsRoutes from './routes/products';
import stockRoutes from './routes/stock';
import { startSalesConsumer } from './consumers/salesConsumer';

const log = createLogger({ service: 'inventory-service' });

// ── ENV Validation ──────────────────────────────────────────────────────────
const REQUIRED_ENV = ['MONGODB_URI', 'JWT_SECRET', 'RABBITMQ_URL'];
const missingEnv = REQUIRED_ENV.filter(k => !process.env[k]);
if (missingEnv.length > 0) {
  log.fatal({ missingEnv }, 'Missing required environment variables — aborting');
  process.exit(1);
}

const PORT = parseInt(process.env.INVENTORY_SERVICE_PORT ?? '3004', 10);
const MONGO_URI = process.env.MONGODB_URI!;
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
  await mongoose.connect(`${MONGO_URI}/${DB_NAMES.INVENTORY}`);
  log.info('MongoDB connected (pos_inventory)');

  await connectRabbit(RABBITMQ_URL);
  await setupTopology();
  await startSalesConsumer();
  log.info('RabbitMQ consumer started');

  const fastify = Fastify({ logger: false });

  await fastify.register(cors, { origin: true });

  // ── Swagger / OpenAPI 3.0 ────────────────────────────────────────────────
  await fastify.register(swagger, {
    openapi: {
      openapi: '3.0.0',
      info: {
        title: 'Inventory Service API',
        description: 'Product catalogue, stock balances and stock movements. Requires x-tenant-id header (injected by API Gateway).',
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
    async () => ({ status: 'ok', service: 'inventory-service' }),
  );

  await fastify.register(productsRoutes, { prefix: '/products' });
  await fastify.register(stockRoutes, { prefix: '/stock' });

  await fastify.listen({ port: PORT, host: '0.0.0.0' });
  log.info({ port: PORT }, 'Inventory service started');
}

main().catch(err => {
  log.error({ err }, 'Failed to start inventory-service');
  process.exit(1);
});

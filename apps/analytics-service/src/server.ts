import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import mongoose from 'mongoose';
import { createLogger } from '@pos/observability';
import { DB_NAMES } from '@pos/shared';
import { connect as connectRabbit, setupTopology } from '@pos/event-bus';
import reportsRoutes from './routes/reports';
import { startAnalyticsConsumer } from './consumers/salesConsumer';

const log = createLogger({ service: 'analytics-service' });

// ── ENV Validation ──────────────────────────────────────────────────────────
const REQUIRED_ENV = ['MONGODB_URI', 'RABBITMQ_URL'];
const missingEnv = REQUIRED_ENV.filter(k => !process.env[k]);
if (missingEnv.length > 0) {
  log.fatal({ missingEnv }, 'Missing required environment variables — aborting');
  process.exit(1);
}

const PORT = parseInt(process.env.ANALYTICS_SERVICE_PORT ?? '3006', 10);
const MONGO_URI = process.env.MONGODB_URI!;
// FIX: pass RABBITMQ_URL explicitly instead of calling connectRabbit() with no args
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
  await mongoose.connect(`${MONGO_URI}/${DB_NAMES.ANALYTICS}`);
  log.info('MongoDB connected (pos_analytics)');

  await connectRabbit(RABBITMQ_URL);
  await setupTopology();
  log.info('RabbitMQ connected');

  const fastify = Fastify({ logger: false });

  await fastify.register(cors, { origin: true });

  // ── Swagger / OpenAPI 3.0 ────────────────────────────────────────────────
  await fastify.register(swagger, {
    openapi: {
      openapi: '3.0.0',
      info: {
        title: 'Analytics Service API',
        description: 'Sales reports, revenue analytics and business intelligence. Requires x-tenant-id header (injected by API Gateway).',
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
    async () => ({ status: 'ok', service: 'analytics-service' }),
  );

  await fastify.register(reportsRoutes, { prefix: '/reports' });

  await fastify.listen({ port: PORT, host: '0.0.0.0' });
  log.info({ port: PORT }, 'Analytics service started');

  await startAnalyticsConsumer();
  log.info('Analytics sales consumer started');
}

main().catch(err => {
  log.error({ err }, 'Failed to start analytics-service');
  process.exit(1);
});

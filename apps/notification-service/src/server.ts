import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { createLogger } from '@pos/observability';
import notificationsRoutes from './routes/notifications';

const log = createLogger({ service: 'notification-service' });

const PORT = parseInt(process.env.NOTIFICATION_SERVICE_PORT ?? '3007', 10);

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
  const fastify = Fastify({ logger: false });

  await fastify.register(cors, { origin: true });

  // ── Swagger / OpenAPI 3.0 ────────────────────────────────────────────────
  await fastify.register(swagger, {
    openapi: {
      openapi: '3.0.0',
      info: {
        title: 'Notification Service API',
        description: 'Notification dispatch: Telegram, Email and internal tool calls from AI orchestrator.',
        version: '1.0.0',
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
          internalKey: {
            type: 'apiKey',
            in: 'header',
            name: 'x-internal-api-key',
          },
        },
      },
      security: [{ internalKey: [] }],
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
    async () => ({ status: 'ok', service: 'notification-service' }),
  );

  await fastify.register(notificationsRoutes, { prefix: '/notifications' });

  await fastify.listen({ port: PORT, host: '0.0.0.0' });
  log.info({ port: PORT }, 'Notification service started');
}

main().catch(err => {
  log.error({ err }, 'Failed to start notification-service');
  process.exit(1);
});

import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import mongoose from 'mongoose';
import { createLogger } from '@pos/observability';
import { DB_NAMES } from '@pos/shared';
import authenticatePlugin from './plugins/authenticate';
import chatRoutes from './routes/chat';
import jobsRoutes from './routes/jobs';
import usageRoutes from './routes/usage';
import auditRoutes from './routes/audit';
import { startReorderWorker } from './workers/reorderWorker';

const log = createLogger({ service: 'ai-orchestrator-service' });

// ── ENV Validation ──────────────────────────────────────────────────────────
const REQUIRED_ENV = ['MONGODB_URI', 'JWT_SECRET', 'ANTHROPIC_API_KEY'];
const missingEnv = REQUIRED_ENV.filter(k => !process.env[k]);
if (missingEnv.length > 0) {
  log.fatal({ missingEnv }, 'Missing required environment variables — aborting');
  process.exit(1);
}

const PORT = parseInt(process.env.AI_ORCHESTRATOR_PORT ?? '3010', 10);
const MONGO_URI = process.env.MONGODB_URI!;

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
  await mongoose.connect(`${MONGO_URI}/${DB_NAMES.AI}`);
  log.info('MongoDB connected (pos_ai)');

  const fastify = Fastify({ logger: false });

  await fastify.register(cors, { origin: true });

  // ── Swagger / OpenAPI 3.0 ────────────────────────────────────────────────
  await fastify.register(swagger, {
    openapi: {
      openapi: '3.0.0',
      info: {
        title: 'AI Orchestrator Service API',
        description:
          'Claude AI integration: chat sessions, background AI jobs, token usage tracking and security audit logs. ' +
          'All requests are tenant-isolated. Requires x-tenant-id header (injected by API Gateway).',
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
    async () => ({ status: 'ok', service: 'ai-orchestrator-service' }),
  );

  // FIX: prefix routes with /ai so api-gateway proxy /ai/* → upstream /ai/* matches correctly
  await fastify.register(chatRoutes, { prefix: '/ai/chat' });
  await fastify.register(jobsRoutes, { prefix: '/ai/jobs' });
  await fastify.register(usageRoutes, { prefix: '/ai/usage' });
  await fastify.register(auditRoutes, { prefix: '/ai/audit' });

  await fastify.listen({ port: PORT, host: '0.0.0.0' });
  log.info({ port: PORT }, 'AI Orchestrator service started');

  startReorderWorker();
}

main().catch(err => {
  log.error({ err }, 'Failed to start ai-orchestrator-service');
  process.exit(1);
});

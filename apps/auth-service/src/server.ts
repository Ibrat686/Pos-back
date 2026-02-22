import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import mongoose from 'mongoose';
import { createLogger } from '@pos/observability';
import { DB_NAMES } from '@pos/shared';
import authRoutes from './routes/auth';

const log = createLogger({ service: 'auth-service' });

// ── ENV Validation ──────────────────────────────────────────────────────────
const REQUIRED_ENV = ['MONGODB_URI', 'JWT_SECRET'];
const missingEnv = REQUIRED_ENV.filter(k => !process.env[k]);
if (missingEnv.length > 0) {
  log.fatal({ missingEnv }, 'Missing required environment variables — aborting');
  process.exit(1);
}

const PORT = parseInt(process.env.AUTH_SERVICE_PORT ?? '3001', 10);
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
  await mongoose.connect(`${MONGO_URI}/${DB_NAMES.AUTH}`);
  log.info('MongoDB connected (pos_auth)');

  const fastify = Fastify({ logger: false });

  await fastify.register(cors, { origin: true });

  // ── Swagger / OpenAPI 3.0 ────────────────────────────────────────────────
  await fastify.register(swagger, {
    openapi: {
      openapi: '3.0.0',
      info: {
        title: 'Auth Service API',
        description: 'Authentication, JWT issuance, refresh tokens and user management',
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
    async () => ({ status: 'ok', service: 'auth-service' }),
  );

  await fastify.register(authRoutes, { prefix: '/auth' });

  await fastify.listen({ port: PORT, host: '0.0.0.0' });
  log.info({ port: PORT }, 'Auth service started');
}

main().catch(err => {
  log.error({ err }, 'Failed to start auth-service');
  process.exit(1);
});

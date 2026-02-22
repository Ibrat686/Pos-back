import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import httpProxy from '@fastify/http-proxy';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { createLogger } from '@pos/observability';
import { randomUUID } from 'crypto';
import type { RequestUser } from '@pos/shared';
import authenticatePlugin from './plugins/authenticate';

declare module 'fastify' {
  interface FastifyRequest {
    user?: RequestUser;
  }
}

const log = createLogger({ service: 'api-gateway' });

// ── ENV Validation ──────────────────────────────────────────────────────────
const REQUIRED_ENV = ['JWT_SECRET', 'AUTH_SERVICE_URL'];
const missingEnv = REQUIRED_ENV.filter(k => !process.env[k]);
if (missingEnv.length > 0) {
  log.fatal({ missingEnv }, 'Missing required environment variables — aborting');
  process.exit(1);
}

const PORT = parseInt(process.env.API_GATEWAY_PORT ?? '3000', 10);

const SERVICE_URLS = {
  auth: process.env.AUTH_SERVICE_URL ?? 'http://localhost:3001',
  tenant: process.env.TENANT_SERVICE_URL ?? 'http://localhost:3002',
  sales: process.env.SALES_SERVICE_URL ?? 'http://localhost:3003',
  inventory: process.env.INVENTORY_SERVICE_URL ?? 'http://localhost:3004',
  billing: process.env.BILLING_SERVICE_URL ?? 'http://localhost:3005',
  analytics: process.env.ANALYTICS_SERVICE_URL ?? 'http://localhost:3006',
  notification: process.env.NOTIFICATION_SERVICE_URL ?? 'http://localhost:3007',
  // FIX: was OFFLINE_SYNC_URL (undefined) + wrong default port 3013
  sync: process.env.OFFLINE_SYNC_SERVICE_URL ?? 'http://localhost:3008',
  ai: process.env.AI_ORCHESTRATOR_URL ?? 'http://localhost:3010',
};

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
  const fastify = Fastify({ logger: false, genReqId: () => randomUUID() });

  // ── Plugins ──────────────────────────────────────────────────────────────
  await fastify.register(cors, { origin: true });
  await fastify.register(rateLimit, {
    max: 200,
    timeWindow: '1 minute',
    skipOnError: true,
    keyGenerator: req => (req as any).user?.tenantId ?? req.ip,
  });

  // ── Swagger / OpenAPI 3.0 ────────────────────────────────────────────────
  await fastify.register(swagger, {
    openapi: {
      openapi: '3.0.0',
      info: {
        title: 'POS Platform — API Gateway',
        description:
          'Central gateway: JWT auth, rate limiting, reverse-proxy to all microservices. ' +
          'All endpoints require Bearer JWT except /health, /auth/login, /auth/refresh.',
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

  // ── Forward tenant context after auth ────────────────────────────────────
  fastify.addHook('preHandler', async request => {
    if (request.user) {
      request.headers['x-tenant-id'] = request.user.tenantId;
      request.headers['x-user-id'] = request.user.sub;
      request.headers['x-user-role'] = request.user.role;
      if (request.user.branchIds?.length) {
        request.headers['x-branch-ids'] = request.user.branchIds.join(',');
      }
    }
  });

  // ── Health ────────────────────────────────────────────────────────────────
  fastify.get(
    '/health',
    {
      schema: {
        tags: ['System'],
        summary: 'API Gateway health check',
        security: [],
        response: {
          200: {
            type: 'object',
            properties: {
              status: { type: 'string'},
              service: { type: 'string' },
              upstreams: { type: 'object' },
            },
          },
        },
      },
    },
    async () => ({ status: 'ok', service: 'api-gateway', upstreams: SERVICE_URLS }),
  );

  // ── Proxy Routes ──────────────────────────────────────────────────────────
  const proxyRoutes: Array<{ prefix: string; upstream: string }> = [
    { prefix: '/auth', upstream: SERVICE_URLS.auth },
    { prefix: '/tenants', upstream: SERVICE_URLS.tenant },
    { prefix: '/branches', upstream: SERVICE_URLS.tenant },
    { prefix: '/orders', upstream: SERVICE_URLS.sales },
    { prefix: '/shifts', upstream: SERVICE_URLS.sales },
    { prefix: '/products', upstream: SERVICE_URLS.inventory },
    { prefix: '/stock', upstream: SERVICE_URLS.inventory },
    { prefix: '/reports', upstream: SERVICE_URLS.analytics },
    { prefix: '/ai', upstream: SERVICE_URLS.ai },
    { prefix: '/sync', upstream: SERVICE_URLS.sync },
    { prefix: '/billing', upstream: SERVICE_URLS.billing },
    { prefix: '/notifications', upstream: SERVICE_URLS.notification },
  ];

  for (const route of proxyRoutes) {
    await fastify.register(httpProxy, {
      upstream: route.upstream,
      prefix: route.prefix,
      rewritePrefix: route.prefix,
      http2: false,
    });
  }

  await fastify.listen({ port: PORT, host: '0.0.0.0' });
  log.info({ port: PORT }, 'API Gateway started');
}

main().catch(err => {
  log.error({ err }, 'Failed to start api-gateway');
  process.exit(1);
});

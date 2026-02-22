import type { FastifyPluginAsync } from 'fastify';
import { successBody, errorBody } from '@pos/shared';
import type { RequestUser } from '@pos/shared';

declare module 'fastify' {
  interface FastifyRequest {
    user: RequestUser;
  }
}

const errorResponse = {
  type: 'object' as const,
  properties: {
    success: { type: 'boolean' as const },
    error: { type: 'string' as const },
    code: { type: 'string' as const },
  },
};

const INTERNAL_KEY = process.env.INTERNAL_API_KEY ?? '';

const billingRoutes: FastifyPluginAsync = async fastify => {
  // Auth hook
  fastify.addHook('preHandler', async (request, reply) => {
    const tenantId = request.headers['x-tenant-id'] as string | undefined;
    const userId = request.headers['x-user-id'] as string | undefined;
    const role = request.headers['x-user-role'] as string | undefined;

    // /billing/plans is a public endpoint — no auth required
    if (request.url.endsWith('/plans')) return;

    if (INTERNAL_KEY && request.headers['x-internal-api-key'] === INTERNAL_KEY) {
      request.user = {
        sub: 'internal',
        tenantId: tenantId ?? 'internal',
        role: 'super_admin',
        branchIds: [],
      };
      return;
    }
    if (!tenantId || !userId || !role) {
      return reply.status(401).send({ success: false, error: 'Unauthorized', code: 'UNAUTHORIZED' });
    }
    request.user = { sub: userId, tenantId, role: role as RequestUser['role'], branchIds: [] };
  });

  // GET /billing/subscription
  fastify.get(
    '/subscription',
    {
      schema: {
        tags: ['Billing'],
        summary: "Get tenant's current subscription",
        headers: {
          type: 'object',
          properties: { 'x-tenant-id': { type: 'string' } },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  tenantId: { type: 'string' },
                  plan: { type: 'string' },
                  status: { type: 'string' },
                },
              },
            },
          },
          401: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        const { tenantId } = request.user;
        return reply.status(200).send(successBody({ tenantId, plan: 'starter', status: 'active' }));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // POST /billing/subscription
  fastify.post(
    '/subscription',
    {
      schema: {
        tags: ['Billing'],
        summary: 'Update subscription plan (tenant_admin/super_admin)',
        body: {
          type: 'object',
          properties: {
            plan: { type: 'string', enum: ['starter', 'pro', 'enterprise'] },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'object', additionalProperties: true },
            },
          },
          403: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        const { role } = request.user;
        if (!['tenant_admin', 'super_admin'].includes(role)) {
          return reply.status(403).send({ success: false, error: 'Forbidden', code: 'FORBIDDEN' });
        }
        return reply.status(200).send(successBody({ message: 'TODO: update subscription' }));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // GET /billing/plans
  fastify.get(
    '/plans',
    {
      schema: {
        tags: ['Billing'],
        summary: 'List all available plans',
        security: [],
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    priceUsd: { type: 'number' },
                    maxBranches: { type: 'number' },
                    maxUsers: { type: 'number' },
                    maxOrders: { type: 'number' },
                  },
                },
              },
            },
          },
        },
      },
    },
    async (_request, reply) => {
      return reply.status(200).send(
        successBody([
          {
            id: 'starter',
            name: 'Starter',
            priceUsd: 0,
            maxBranches: 1,
            maxUsers: 3,
            maxOrders: 500,
          },
          {
            id: 'pro',
            name: 'Pro',
            priceUsd: 49,
            maxBranches: 5,
            maxUsers: 20,
            maxOrders: 10000,
          },
          {
            id: 'enterprise',
            name: 'Enterprise',
            priceUsd: 199,
            maxBranches: -1,
            maxUsers: -1,
            maxOrders: -1,
          },
        ]),
      );
    },
  );

  // POST /billing/webhooks/stripe
  fastify.post(
    '/webhooks/stripe',
    {
      schema: {
        tags: ['Billing'],
        summary: 'Stripe webhook receiver',
        security: [],
        response: {
          200: {
            type: 'object',
            properties: { received: { type: 'boolean' } },
          },
        },
      },
    },
    async (_request, reply) => {
      // TODO: handle Stripe webhook events
      return reply.status(200).send({ received: true });
    },
  );
};

export default billingRoutes;

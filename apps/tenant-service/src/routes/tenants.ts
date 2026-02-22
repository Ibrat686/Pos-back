import type { FastifyPluginAsync } from 'fastify';
import { successBody, errorBody } from '@pos/shared';
import { ForbiddenError } from '@pos/shared';
import * as tenantService from '../services/tenantService';

const errorResponse = {
  type: 'object' as const,
  properties: {
    success: { type: 'boolean' as const },
    error: { type: 'string' as const },
    code: { type: 'string' as const },
  },
};

const tenantsRoutes: FastifyPluginAsync = async fastify => {
  // POST /tenants — super_admin only
  fastify.post(
    '/',
    {
      schema: {
        tags: ['Tenants'],
        summary: 'Create a new tenant (super_admin only)',
        body: {
          type: 'object',
          required: ['name', 'slug', 'adminEmail'],
          properties: {
            name: { type: 'string' },
            slug: { type: 'string', pattern: '^[a-z0-9-]+$' },
            plan: { type: 'string', enum: ['starter', 'pro', 'enterprise'] },
            adminEmail: { type: 'string', format: 'email' },
          },
        },
        response: {
          201: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'object', additionalProperties: true },
            },
          },
          403: errorResponse,
          422: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        if (request.user.role !== 'super_admin') throw new ForbiddenError('Super admin only');
        const body = request.body as {
          name: string;
          slug: string;
          plan?: string;
          adminEmail: string;
        };
        const tenant = await tenantService.createTenant(body);
        return reply.status(201).send(successBody(tenant));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // GET /tenants — super_admin only
  fastify.get(
    '/',
    {
      schema: {
        tags: ['Tenants'],
        summary: 'List all tenants (super_admin only)',
        querystring: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['active', 'suspended', 'trial'] },
            page: { type: 'string' },
            limit: { type: 'string' },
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
        if (request.user.role !== 'super_admin') throw new ForbiddenError('Super admin only');
        const q = request.query as { status?: string; page?: string; limit?: string };
        const result = await tenantService.listTenants({
          status: q.status,
          page: q.page ? parseInt(q.page) : undefined,
          limit: q.limit ? parseInt(q.limit) : undefined,
        });
        return reply.status(200).send(successBody(result));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // GET /tenants/me — current tenant
  fastify.get(
    '/me',
    {
      schema: {
        tags: ['Tenants'],
        summary: 'Get current tenant details',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'object', additionalProperties: true },
            },
          },
          404: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        const tenant = await tenantService.getTenant(request.user.tenantId);
        return reply.status(200).send(successBody(tenant));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // GET /tenants/:tenantId
  fastify.get<{ Params: { tenantId: string } }>(
    '/:tenantId',
    {
      schema: {
        tags: ['Tenants'],
        summary: 'Get tenant by ID',
        params: {
          type: 'object',
          properties: { tenantId: { type: 'string' } },
          required: ['tenantId'],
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
          404: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        if (
          request.user.role !== 'super_admin' &&
          request.user.tenantId !== request.params.tenantId
        ) {
          throw new ForbiddenError();
        }
        const tenant = await tenantService.getTenant(request.params.tenantId);
        return reply.status(200).send(successBody(tenant));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // PATCH /tenants/:tenantId/settings
  fastify.patch<{ Params: { tenantId: string } }>(
    '/:tenantId/settings',
    {
      schema: {
        tags: ['Tenants'],
        summary: 'Update tenant settings (tenant_admin or super_admin)',
        params: {
          type: 'object',
          properties: { tenantId: { type: 'string' } },
          required: ['tenantId'],
        },
        body: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            timezone: { type: 'string' },
            currency: { type: 'string' },
            taxRate: { type: 'number' },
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
        if (!['super_admin', 'tenant_admin'].includes(request.user.role)) {
          throw new ForbiddenError();
        }
        if (
          request.user.role === 'tenant_admin' &&
          request.user.tenantId !== request.params.tenantId
        ) {
          throw new ForbiddenError();
        }
        const body = request.body as Parameters<typeof tenantService.updateTenantSettings>[1];
        const tenant = await tenantService.updateTenantSettings(request.params.tenantId, body);
        return reply.status(200).send(successBody(tenant));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // PATCH /tenants/:tenantId/status — super_admin only
  fastify.patch<{ Params: { tenantId: string } }>(
    '/:tenantId/status',
    {
      schema: {
        tags: ['Tenants'],
        summary: 'Update tenant status (super_admin only)',
        params: {
          type: 'object',
          properties: { tenantId: { type: 'string' } },
          required: ['tenantId'],
        },
        body: {
          type: 'object',
          required: ['status'],
          properties: {
            status: { type: 'string', enum: ['active', 'suspended', 'trial'] },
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
        if (request.user.role !== 'super_admin') throw new ForbiddenError('Super admin only');
        const { status } = request.body as { status: 'active' | 'suspended' | 'trial' };
        const tenant = await tenantService.updateTenantStatus(request.params.tenantId, status);
        return reply.status(200).send(successBody(tenant));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );
};

export default tenantsRoutes;

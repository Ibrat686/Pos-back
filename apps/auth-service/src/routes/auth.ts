import type { FastifyPluginAsync } from 'fastify';
import { loginSchema, refreshTokenSchema, registerUserSchema } from '@pos/shared';
import { successBody, errorBody } from '@pos/shared';
import { UnauthorizedError } from '@pos/shared';
import * as authService from '../services/authService';
import type { UserRole } from '@pos/shared';

const INTERNAL_KEY = process.env.INTERNAL_API_KEY ?? '';

// ── Shared response schemas ────────────────────────────────────────────────
const errorResponse = {
  type: 'object' as const,
  properties: {
    success: { type: 'boolean' as const},
    error: { type: 'string' as const },
    code: { type: 'string' as const },
  },
};

const authRoutes: FastifyPluginAsync = async fastify => {
  // POST /auth/login
  fastify.post(
    '/login',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Login with email + password',
        security: [],
        body: {
          type: 'object',
          required: ['email', 'password'],
          properties: {
            email: { type: 'string', format: 'email'},
            password: { type: 'string', minLength: 8},
            deviceId: { type: 'string' },
            deviceName: { type: 'string' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  accessToken: { type: 'string' },
                  refreshToken: { type: 'string' },
                  expiresIn: { type: 'number' },
                  user: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      email: { type: 'string' },
                      name: { type: 'string' },
                      role: { type: 'string' },
                      tenantId: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
          401: errorResponse,
          422: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        const body = loginSchema.parse(request.body) as {
          email: string;
          password: string;
          deviceId?: string;
          deviceName?: string;
        };
        const result = await authService.loginUser({
          email: body.email,
          password: body.password,
          deviceId: body.deviceId,
          deviceName: body.deviceName,
        });
        return reply.status(200).send(successBody(result));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // POST /auth/refresh
  fastify.post(
    '/refresh',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Refresh access token',
        security: [],
        body: {
          type: 'object',
          required: ['refreshToken'],
          properties: {
            refreshToken: { type: 'string' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  accessToken: { type: 'string' },
                  expiresIn: { type: 'number' },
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
        const body = refreshTokenSchema.parse(request.body) as { refreshToken: string };
        const result = await authService.refreshAccessToken(body.refreshToken);
        return reply.status(200).send(successBody(result));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // POST /auth/logout
  fastify.post(
    '/logout',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Revoke refresh token and logout',
        security: [],
        body: {
          type: 'object',
          required: ['refreshToken'],
          properties: {
            refreshToken: { type: 'string' },
          },
        },
        response: {
          204: { type: 'null' },
          400: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        const body = refreshTokenSchema.parse(request.body) as { refreshToken: string };
        await authService.revokeRefreshToken(body.refreshToken);
        return reply.status(204).send();
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // GET /auth/verify — used by api-gateway
  fastify.get(
    '/verify',
    {
      schema: {
        tags: ['Auth (Internal)'],
        summary: 'Verify JWT and return decoded user (used by api-gateway)',
        headers: {
          type: 'object',
          properties: {
            authorization: { type: 'string'},
          },
          required: ['authorization'],
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  sub: { type: 'string' },
                  tenantId: { type: 'string' },
                  role: { type: 'string' },
                  branchIds: { type: 'array', items: { type: 'string' } },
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
        const authHeader = request.headers.authorization;
        if (!authHeader?.startsWith('Bearer ')) {
          throw new UnauthorizedError('Missing authorization header');
        }
        const payload = await authService.verifyAccessToken(authHeader.slice(7));
        return reply.status(200).send(successBody(payload));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // POST /auth/users — internal: create user
  fastify.post(
    '/users',
    {
      schema: {
        tags: ['Auth (Internal)'],
        summary: 'Create user — internal endpoint (requires x-internal-api-key)',
        headers: {
          type: 'object',
          properties: {
            'x-internal-api-key': { type: 'string' },
            'x-tenant-id': { type: 'string' },
          },
        },
        body: {
          type: 'object',
          required: ['email', 'password', 'name', 'role'],
          properties: {
            email: { type: 'string', format: 'email' },
            password: { type: 'string', minLength: 8 },
            name: { type: 'string' },
            role: { type: 'string', enum: ['super_admin', 'tenant_admin', 'manager', 'cashier'] },
            branchIds: { type: 'array', items: { type: 'string' } },
            tenantId: { type: 'string' },
          },
        },
        response: {
          201: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  email: { type: 'string' },
                },
              },
            },
          },
          401: errorResponse,
          422: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        if (request.headers['x-internal-api-key'] !== INTERNAL_KEY) {
          throw new UnauthorizedError('Invalid internal key');
        }
        const body = registerUserSchema.parse(request.body) as {
          email: string;
          password: string;
          name: string;
          role: UserRole;
          branchIds: string[];
          tenantId?: string;
        };
        const tenantId =
          (request.headers['x-tenant-id'] as string | undefined) ??
          (body as { tenantId?: string }).tenantId;
        if (!tenantId) throw new Error('tenantId required');

        const user = await authService.createUser({
          tenantId,
          email: body.email,
          password: body.password,
          name: body.name,
          role: body.role,
          branchIds: body.branchIds,
        });
        return reply.status(201).send(successBody({ id: user._id.toString(), email: user.email }));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // GET /auth/users/:userId — internal
  fastify.get<{ Params: { userId: string } }>(
    '/users/:userId',
    {
      schema: {
        tags: ['Auth (Internal)'],
        summary: 'Get user by ID — internal endpoint',
        params: {
          type: 'object',
          properties: { userId: { type: 'string' } },
          required: ['userId'],
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'object', additionalProperties: true },
            },
          },
          401: errorResponse,
          404: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        if (request.headers['x-internal-api-key'] !== INTERNAL_KEY) {
          throw new UnauthorizedError('Invalid internal key');
        }
        const user = await authService.getUserById(request.params.userId);
        return reply.status(200).send(
          successBody({
            id: user._id.toString(),
            tenantId: user.tenantId,
            email: user.email,
            name: user.name,
            role: user.role,
            branchIds: user.branchIds,
            isActive: user.isActive,
          }),
        );
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // GET /auth/users — internal: list users by tenant
  fastify.get(
    '/users',
    {
      schema: {
        tags: ['Auth (Internal)'],
        summary: 'List users by tenant — internal endpoint',
        headers: {
          type: 'object',
          properties: {
            'x-internal-api-key': { type: 'string' },
            'x-tenant-id': { type: 'string' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'array', items: { type: 'object', additionalProperties: true } },
            },
          },
          401: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        if (request.headers['x-internal-api-key'] !== INTERNAL_KEY) {
          throw new UnauthorizedError('Invalid internal key');
        }
        const tenantId = request.headers['x-tenant-id'] as string;
        if (!tenantId) throw new Error('x-tenant-id header required');
        const users = await authService.listUsers(tenantId);
        return reply.status(200).send(
          successBody(
            users.map(u => ({
              id: u._id.toString(),
              email: u.email,
              name: u.name,
              role: u.role,
              branchIds: u.branchIds,
            })),
          ),
        );
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );
};

export default authRoutes;

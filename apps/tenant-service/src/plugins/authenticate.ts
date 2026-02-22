import fp from 'fastify-plugin';
import type { FastifyPluginAsync } from 'fastify';
import type { RequestUser } from '@pos/shared';

declare module 'fastify' {
  interface FastifyRequest {
    user: RequestUser;
  }
}

const INTERNAL_KEY = process.env.INTERNAL_API_KEY ?? '';

const authenticatePlugin: FastifyPluginAsync = async fastify => {
  fastify.decorateRequest('user', null);

  fastify.addHook('preHandler', async (request, reply) => {
    // Allow internal service calls
    if (INTERNAL_KEY && request.headers['x-internal-api-key'] === INTERNAL_KEY) {
      const tenantId = (request.headers['x-tenant-id'] as string) ?? 'internal';
      request.user = { sub: 'internal', tenantId, role: 'super_admin', branchIds: [] };
      return;
    }

    const tenantId = request.headers['x-tenant-id'] as string | undefined;
    const userId = request.headers['x-user-id'] as string | undefined;
    const role = request.headers['x-user-role'] as string | undefined;

    if (!tenantId || !userId || !role) {
      return reply.status(401).send({ success: false, error: 'Unauthorized', code: 'UNAUTHORIZED' });
    }

    const branchIds = ((request.headers['x-branch-ids'] as string) ?? '')
      .split(',')
      .filter(Boolean);

    request.user = { sub: userId, tenantId, role: role as RequestUser['role'], branchIds };
  });
};

export default fp(authenticatePlugin);

import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import type { RequestUser } from '@pos/shared';
import { createAuthClient } from '@pos/http-client';

declare module 'fastify' {
  interface FastifyRequest {
    user?: RequestUser;
  }
}

const authClient = createAuthClient();

/** Verify JWT by calling auth-service /auth/verify */
const authenticatePlugin: FastifyPluginAsync = async fastify => {
  fastify.decorateRequest('user', undefined);

  fastify.addHook('onRequest', async (request: FastifyRequest, reply) => {
    const publicPaths = ['/health', '/auth/login', '/auth/refresh', '/auth/logout', '/billing/plans'];
    if (publicPaths.some(p => request.url.startsWith(p))) return;

    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return reply.status(401).send({
        success: false,
        error: 'Missing authorization header',
        code: 'UNAUTHORIZED',
      });
    }

    try {
      const resp = await authClient.get<{ success: boolean; data: RequestUser }>('/auth/verify', {
        authToken: authHeader.slice(7),
      });
      if (!resp.data.success || !resp.data.data) {
        return reply.status(401).send({ success: false, error: 'Unauthorized', code: 'UNAUTHORIZED' });
      }
      request.user = resp.data.data;
    } catch {
      return reply.status(401).send({ success: false, error: 'Unauthorized', code: 'UNAUTHORIZED' });
    }
  });
};

export default fp(authenticatePlugin);

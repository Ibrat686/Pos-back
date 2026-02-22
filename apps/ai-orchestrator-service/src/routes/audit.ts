import type { FastifyPluginAsync } from 'fastify';
import { successBody, errorBody, ForbiddenError } from '@pos/shared';
import type { RequestUser } from '@pos/shared';
import { AuditService } from '../services/auditService';

declare module 'fastify' {
  interface FastifyRequest { user: RequestUser; }
}

const auditSvc = new AuditService();

const AUDIT_ALLOWED_ROLES: ReadonlyArray<string> = ['manager', 'tenant_admin', 'super_admin'];

const auditRoutes: FastifyPluginAsync = async fastify => {
  // GET /audit — query audit logs
  // Query params: from, to, userId, limit
  fastify.get('/', async (request, reply) => {
    try {
      const { tenantId, role } = request.user;

      if (!AUDIT_ALLOWED_ROLES.includes(role)) {
        throw new ForbiddenError('Access to audit logs requires manager role or above');
      }

      const { from, to, userId, limit } = request.query as {
        from?: string;
        to?: string;
        userId?: string;
        limit?: string;
      };

      const logs = await auditSvc.query(tenantId, {
        from,
        to,
        userId,
        limit: limit ? parseInt(limit, 10) : undefined,
      });

      return reply.status(200).send(successBody(logs));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });
};

export default auditRoutes;

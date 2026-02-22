import type { FastifyPluginAsync } from 'fastify';
import { successBody, errorBody, aiBudgetBodySchema, ForbiddenError } from '@pos/shared';
import type { RequestUser } from '@pos/shared';
import { BudgetService } from '../services/budgetService';

declare module 'fastify' {
  interface FastifyRequest { user: RequestUser; }
}

const budget = new BudgetService();

const BUDGET_ADMIN_ROLES: ReadonlyArray<string> = ['tenant_admin', 'super_admin'];

const usageRoutes: FastifyPluginAsync = async fastify => {
  // GET /usage — get current month usage for tenant
  fastify.get('/', async (request, reply) => {
    try {
      const { tenantId } = request.user;
      const usage = await budget.getUsage(tenantId);
      return reply.status(200).send(successBody(usage));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // POST /usage/budgets — update monthly budget cap (tenant_admin/super_admin only)
  fastify.post('/budgets', async (request, reply) => {
    try {
      const { tenantId, role } = request.user;

      if (!BUDGET_ADMIN_ROLES.includes(role)) {
        throw new ForbiddenError('Only tenant_admin or super_admin can update budget cap');
      }

      const body = aiBudgetBodySchema.parse(request.body);
      await budget.updateCap(tenantId, body.monthlyCapUsd);

      return reply.status(200).send(successBody({ updated: true, monthlyCapUsd: body.monthlyCapUsd }));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });
};

export default usageRoutes;

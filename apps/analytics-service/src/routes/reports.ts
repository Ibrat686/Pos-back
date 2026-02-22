import type { FastifyPluginAsync } from 'fastify';
import { successBody, errorBody } from '@pos/shared';
import type { RequestUser } from '@pos/shared';
import { SalesSummary } from '../models/SalesSummary';

declare module 'fastify' {
  interface FastifyRequest {
    user: RequestUser;
  }
}

const INTERNAL_KEY = process.env.INTERNAL_API_KEY ?? '';

const reportsRoutes: FastifyPluginAsync = async fastify => {
  // Auth hook: read x-headers from gateway
  fastify.addHook('preHandler', async (request, reply) => {
    const tenantId = request.headers['x-tenant-id'] as string | undefined;
    const userId = request.headers['x-user-id'] as string | undefined;
    const role = request.headers['x-user-role'] as string | undefined;

    // Allow internal key
    if (INTERNAL_KEY && request.headers['x-internal-api-key'] === INTERNAL_KEY) {
      request.user = {
        sub: 'internal',
        tenantId: (tenantId ?? 'internal'),
        role: 'super_admin',
        branchIds: [],
      };
      return;
    }

    if (!tenantId || !userId || !role) {
      return reply.status(401).send({ success: false, error: 'Unauthorized', code: 'UNAUTHORIZED' });
    }
    request.user = {
      sub: userId,
      tenantId,
      role: role as RequestUser['role'],
      branchIds: [],
    };
  });

  // GET /reports/dashboard/overview
  fastify.get('/dashboard/overview', {
    schema: {
      tags: ['Reports'],
      summary: '30-day revenue and order overview',
      headers: { type: 'object', properties: { 'x-tenant-id': { type: 'string' } } },
      response: {
        200: { type: 'object', properties: { success: { type: 'boolean' }, data: { type: 'object', additionalProperties: true } } },
      },
    },
  }, async (request, reply) => {
    try {
      const tenantId = request.user.tenantId;
      const today = new Date().toISOString().slice(0, 10);
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

      const summaries = await SalesSummary.find({
        tenantId,
        date: { $gte: thirtyDaysAgo, $lte: today },
      }).lean();

      const totals = summaries.reduce(
        (acc, s) => ({
          orderCount: acc.orderCount + s.orderCount,
          revenue: acc.revenue + s.revenue,
          refundCount: acc.refundCount + s.refundCount,
          refundAmount: acc.refundAmount + s.refundAmount,
        }),
        { orderCount: 0, revenue: 0, refundCount: 0, refundAmount: 0 },
      );

      return reply.status(200).send(
        successBody({
          period: { from: thirtyDaysAgo, to: today },
          totals,
          netRevenue: totals.revenue - totals.refundAmount,
          summariesByDay: summaries,
        }),
      );
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // GET /reports/sales/summary
  fastify.get('/sales/summary', {
    schema: {
      tags: ['Reports'],
      summary: 'Sales summary with optional date + branch filter',
      querystring: {
        type: 'object',
        properties: {
          branchId: { type: 'string' },
          from: { type: 'string', format: 'date' },
          to: { type: 'string', format: 'date' },
        },
      },
      response: {
        200: { type: 'object', properties: { success: { type: 'boolean' }, data: { type: 'array', items: { type: 'object', additionalProperties: true } } } },
      },
    },
  }, async (request, reply) => {
    try {
      const q = request.query as { branchId?: string; from?: string; to?: string };
      const query: Record<string, unknown> = { tenantId: request.user.tenantId };
      if (q.branchId) query.branchId = q.branchId;
      if (q.from || q.to) {
        query.date = {};
        if (q.from) (query.date as Record<string, string>).$gte = q.from.slice(0, 10);
        if (q.to) (query.date as Record<string, string>).$lte = q.to.slice(0, 10);
      }
      const summaries = await SalesSummary.find(query).sort({ date: -1 }).limit(90).lean();
      return reply.status(200).send(successBody(summaries));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // GET /reports/sales/by-branch
  fastify.get('/sales/by-branch', {
    schema: {
      tags: ['Reports'],
      summary: 'Revenue aggregated by branch',
      querystring: {
        type: 'object',
        properties: {
          from: { type: 'string', format: 'date' },
          to: { type: 'string', format: 'date' },
        },
      },
      response: {
        200: { type: 'object', properties: { success: { type: 'boolean' }, data: { type: 'array', items: { type: 'object', additionalProperties: true } } } },
      },
    },
  }, async (request, reply) => {
    try {
      const q = request.query as { from?: string; to?: string };
      const match: Record<string, unknown> = { tenantId: request.user.tenantId };
      if (q.from) match.date = { $gte: q.from.slice(0, 10) };
      if (q.to) (match.date as Record<string, unknown>).$lte = q.to.slice(0, 10);

      const agg = await SalesSummary.aggregate([
        { $match: match },
        {
          $group: {
            _id: '$branchId',
            totalRevenue: { $sum: '$revenue' },
            totalOrders: { $sum: '$orderCount' },
            totalRefunds: { $sum: '$refundAmount' },
          },
        },
        { $sort: { totalRevenue: -1 } },
      ]);
      return reply.status(200).send(successBody(agg));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // Internal tool endpoint for AI orchestrator
  fastify.post('/internal/tools', async (request, reply) => {
    try {
      if (request.headers['x-internal-api-key'] !== INTERNAL_KEY) {
        return reply.status(403).send({ success: false, error: 'Forbidden', code: 'FORBIDDEN' });
      }
      const { toolName, params } = request.body as { toolName: string; params: unknown };
      const tenantId = request.headers['x-tenant-id'] as string;
      // In production, route to specific aggregation function
      return reply.status(200).send(successBody({ toolName, tenantId, params, result: [] }));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });
};

export default reportsRoutes;

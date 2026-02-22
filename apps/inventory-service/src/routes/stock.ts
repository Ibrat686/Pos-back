import type { FastifyPluginAsync } from 'fastify';
import { stockAdjustmentSchema } from '@pos/shared';
import { successBody, errorBody } from '@pos/shared';
import * as stockService from '../services/stockService';
import type { MovementType } from '../models/StockMovement';

const stockRoutes: FastifyPluginAsync = async fastify => {
  // GET /stock/balances
  fastify.get('/balances', async (request, reply) => {
    try {
      const q = request.query as {
        branchId?: string;
        lowStockOnly?: string;
        productIds?: string;
      };
      const balances = await stockService.listStockBalances({
        tenantId: request.user.tenantId,
        branchId: q.branchId,
        lowStockOnly: q.lowStockOnly === 'true',
        productIds: q.productIds ? q.productIds.split(',') : undefined,
      });
      return reply.status(200).send(successBody(balances));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // GET /stock/balances/:branchId/:productId
  fastify.get<{ Params: { branchId: string; productId: string } }>(
    '/balances/:branchId/:productId',
    async (request, reply) => {
      try {
        const balance = await stockService.getStockBalance(
          request.user.tenantId,
          request.params.branchId,
          request.params.productId,
        );
        return reply.status(200).send(successBody(balance));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // POST /stock/adjustments
  fastify.post('/adjustments', async (request, reply) => {
    try {
      const body = stockAdjustmentSchema.parse(request.body) as {
        branchId: string;
        productId: string;
        qty: number;
        type: MovementType;
        note?: string;
      };
      const movement = await stockService.applyStockMovement({
        tenantId: request.user.tenantId,
        branchId: body.branchId,
        productId: body.productId,
        type: body.type,
        qty: body.qty,
        note: body.note,
        createdBy: request.user.sub,
        allowNegative: body.type === 'write_off' || body.type === 'adjustment',
      });
      return reply.status(201).send(successBody(movement));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // POST /stock/recalculate — admin repair
  fastify.post('/recalculate', async (request, reply) => {
    try {
      const body = request.body as { branchId: string; productId: string };
      const qty = await stockService.recalculateBalance(
        request.user.tenantId,
        body.branchId,
        body.productId,
      );
      return reply.status(200).send(successBody({ qty }));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });
};

export default stockRoutes;

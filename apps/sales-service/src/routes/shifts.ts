import type { FastifyPluginAsync } from 'fastify';
import { successBody, errorBody } from '@pos/shared';
import * as shiftService from '../services/shiftService';

const shiftsRoutes: FastifyPluginAsync = async fastify => {
  // POST /shifts — open shift
  fastify.post('/', async (request, reply) => {
    try {
      const body = request.body as {
        branchId: string;
        registerId?: string;
        openingCash: number;
      };
      const shift = await shiftService.openShift({
        tenantId: request.user.tenantId,
        branchId: body.branchId,
        registerId: body.registerId,
        cashierId: request.user.sub,
        openingCash: body.openingCash,
      });
      return reply.status(201).send(successBody(shift));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // GET /shifts
  fastify.get('/', async (request, reply) => {
    try {
      const q = request.query as {
        branchId?: string;
        isOpen?: string;
        page?: string;
        limit?: string;
      };
      const result = await shiftService.listShifts({
        tenantId: request.user.tenantId,
        branchId: q.branchId,
        cashierId: request.user.role === 'cashier' ? request.user.sub : undefined,
        isOpen: q.isOpen !== undefined ? q.isOpen === 'true' : undefined,
        page: q.page ? parseInt(q.page) : undefined,
        limit: q.limit ? parseInt(q.limit) : undefined,
      });
      return reply.status(200).send(successBody(result));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // GET /shifts/active
  fastify.get('/active', async (request, reply) => {
    try {
      const { branchId } = request.query as { branchId: string };
      const shift = await shiftService.getActiveShift(
        request.user.tenantId,
        branchId,
        request.user.sub,
      );
      return reply.status(200).send(successBody(shift));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // POST /shifts/:shiftId/close
  fastify.post<{ Params: { shiftId: string } }>('/:shiftId/close', async (request, reply) => {
    try {
      const body = request.body as { closingCash: number };
      const shift = await shiftService.closeShift({
        shiftId: request.params.shiftId,
        tenantId: request.user.tenantId,
        closingCash: body.closingCash,
      });
      return reply.status(200).send(successBody(shift));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });
};

export default shiftsRoutes;

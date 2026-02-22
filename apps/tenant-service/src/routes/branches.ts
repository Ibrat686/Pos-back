import type { FastifyPluginAsync } from 'fastify';
import { createBranchSchema } from '@pos/shared';
import { successBody, errorBody } from '@pos/shared';
import * as tenantService from '../services/tenantService';

const branchesRoutes: FastifyPluginAsync = async fastify => {
  // POST /branches
  fastify.post('/', async (request, reply) => {
    try {
      const body = createBranchSchema.parse(request.body) as {
        name: string;
        address?: string;
        phone?: string;
      };
      const branch = await tenantService.createBranch(request.user.tenantId, body);
      return reply.status(201).send(successBody(branch));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // GET /branches
  fastify.get('/', async (request, reply) => {
    try {
      const branches = await tenantService.listBranches(request.user.tenantId);
      return reply.status(200).send(successBody(branches));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // GET /branches/:branchId
  fastify.get<{ Params: { branchId: string } }>('/:branchId', async (request, reply) => {
    try {
      const branch = await tenantService.getBranch(
        request.params.branchId,
        request.user.tenantId,
      );
      return reply.status(200).send(successBody(branch));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // PATCH /branches/:branchId
  fastify.patch<{ Params: { branchId: string } }>('/:branchId', async (request, reply) => {
    try {
      const body = request.body as {
        name?: string;
        address?: string;
        phone?: string;
        isActive?: boolean;
      };
      const branch = await tenantService.updateBranch(
        request.params.branchId,
        request.user.tenantId,
        body,
      );
      return reply.status(200).send(successBody(branch));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // GET /branches/:branchId/registers
  fastify.get<{ Params: { branchId: string } }>(
    '/:branchId/registers',
    async (request, reply) => {
      try {
        const registers = await tenantService.listRegisters(
          request.user.tenantId,
          request.params.branchId,
        );
        return reply.status(200).send(successBody(registers));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // POST /branches/:branchId/registers
  fastify.post<{ Params: { branchId: string } }>(
    '/:branchId/registers',
    async (request, reply) => {
      try {
        const { name } = request.body as { name: string };
        const register = await tenantService.createRegister(
          request.user.tenantId,
          request.params.branchId,
          name,
        );
        return reply.status(201).send(successBody(register));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );
};

export default branchesRoutes;

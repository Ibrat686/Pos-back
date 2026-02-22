import type { FastifyPluginAsync } from 'fastify';
import { successBody, errorBody, aiJobBodySchema } from '@pos/shared';
import type { RequestUser } from '@pos/shared';
import { JobService } from '../services/jobService';

declare module 'fastify' {
  interface FastifyRequest { user: RequestUser; }
}

const jobs = new JobService();

const jobsRoutes: FastifyPluginAsync = async fastify => {
  // POST /jobs — create job
  fastify.post('/', async (request, reply) => {
    try {
      const { tenantId, sub: userId } = request.user;
      const body = aiJobBodySchema.parse(request.body);

      const job = await jobs.create(tenantId, userId, {
        type: body.type,
        params: body.params,
        idempotencyKey: body.idempotencyKey,
      });

      return reply.status(201).send(successBody(job));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // GET /jobs — list jobs (optional ?status= filter)
  fastify.get('/', async (request, reply) => {
    try {
      const { tenantId, sub: userId } = request.user;
      const { status } = request.query as { status?: string };

      const list = await jobs.list(tenantId, userId, status);
      return reply.status(200).send(successBody(list));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // GET /jobs/:id — get single job
  fastify.get('/:id', async (request, reply) => {
    try {
      const { tenantId } = request.user;
      const { id } = request.params as { id: string };

      const job = await jobs.get(tenantId, id);
      return reply.status(200).send(successBody(job));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // DELETE /jobs/:id — cancel job
  fastify.delete('/:id', async (request, reply) => {
    try {
      const { tenantId, sub: userId } = request.user;
      const { id } = request.params as { id: string };

      await jobs.cancel(tenantId, userId, id);
      return reply.status(200).send(successBody({ cancelled: true }));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });
};

export default jobsRoutes;

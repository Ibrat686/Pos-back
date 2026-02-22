import type { FastifyPluginAsync } from 'fastify';
import { successBody, errorBody, syncPushSchema, syncPullSchema } from '@pos/shared';
import type { RequestUser } from '@pos/shared';
import { SyncEvent } from '../models/SyncEvent';
import { SyncToken } from '../models/SyncToken';
import { buildBootstrap } from '../services/bootstrapService';
import { replayQueue } from '../workers/replayWorker';

declare module 'fastify' {
  interface FastifyRequest { user: RequestUser; }
}

const syncRoutes: FastifyPluginAsync = async fastify => {
  // POST /sync/bootstrap — get initial data snapshot for a device
  fastify.post('/bootstrap', async (request, reply) => {
    try {
      const { tenantId } = request.user;
      const { branchId } = request.body as { branchId: string };
      const snapshot = await buildBootstrap(tenantId, branchId);
      return reply.status(200).send(successBody(snapshot));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // POST /sync/push — device pushes offline events
  fastify.post('/push', async (request, reply) => {
    try {
      const { tenantId } = request.user;
      const { events } = syncPushSchema.parse(request.body);

      const results: Array<{ id: string; status: 'accepted' | 'duplicate' | 'error'; error?: string }> = [];

      for (const event of events) {
        try {
          // Get next seq number for this branch
          const lastEvent = await SyncEvent.findOne({ tenantId, branchId: event.branchId })
            .sort({ seq: -1 })
            .select('seq')
            .lean();
          const seq = (lastEvent?.seq ?? 0) + 1;

          const doc = await SyncEvent.create({
            tenantId,
            branchId: event.branchId,
            deviceId: event.deviceId,
            type: event.type,
            payload: event.payload,
            idempotencyKey: event.idempotencyKey,
            clientTs: new Date(event.clientTs),
            seq,
          });

          // Enqueue for replay
          await replayQueue.add('replay', { eventId: doc._id.toString() }, {
            jobId: `replay-${doc._id.toString()}`,
            attempts: 3,
            backoff: { type: 'exponential', delay: 1000 },
          });

          results.push({ id: event.id, status: 'accepted' });
        } catch (err: unknown) {
          const code = (err as { code?: number }).code;
          if (code === 11000) {
            // Duplicate key — idempotency
            results.push({ id: event.id, status: 'duplicate' });
          } else {
            results.push({ id: event.id, status: 'error', error: String(err) });
          }
        }
      }

      return reply.status(200).send(successBody({ results }));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });

  // GET /sync/pull — device pulls events since lastSeq
  fastify.get('/pull', async (request, reply) => {
    try {
      const { tenantId } = request.user;
      const q = syncPullSchema.parse(request.query);

      const events = await SyncEvent.find({
        tenantId,
        branchId: q.branchId,
        seq: { $gt: q.lastSeq },
        status: 'replayed',
      })
        .sort({ seq: 1 })
        .limit(200)
        .lean();

      // Update sync token
      const lastSeq = events.length > 0 ? events[events.length - 1].seq : q.lastSeq;
      await SyncToken.findOneAndUpdate(
        { tenantId, branchId: q.branchId, deviceId: q.deviceId },
        { lastSeq, lastSyncAt: new Date() },
        { upsert: true },
      );

      return reply.status(200).send(successBody({ events, lastSeq }));
    } catch (err) {
      const { statusCode, body } = errorBody(err);
      return reply.status(statusCode).send(body);
    }
  });
};

export default syncRoutes;

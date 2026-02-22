import { Worker } from 'bullmq';
import { createLogger } from '@pos/observability';
import mongoose from 'mongoose';

const log = createLogger({ service: 'ai-orchestrator:reorder-worker' });

const REDIS_CONN = {
  host: process.env.REDIS_HOST ?? 'localhost',
  port: parseInt(process.env.REDIS_PORT ?? '6379'),
};

export function startReorderWorker(): void {
  const worker = new Worker(
    'reorder-jobs',
    async job => {
      const { jobId, tenantId, type } = job.data as {
        jobId: string; tenantId: string; type: string; params: Record<string, unknown>;
      };
      log.info({ jobId, type }, 'Processing reorder job');

      try {
        // Update status to processing
        await mongoose.connection.collection('aijobs').updateOne(
          { _id: new mongoose.Types.ObjectId(jobId) },
          { $set: { status: 'processing' } },
        );

        // TODO: actual reorder logic (call inventory service, generate suggestions)
        // For now: simulate completion
        const result = { suggestions: [], note: `Processed ${type} for tenant ${tenantId}` };

        await mongoose.connection.collection('aijobs').updateOne(
          { _id: new mongoose.Types.ObjectId(jobId) },
          { $set: { status: 'completed', result } },
        );

        log.info({ jobId }, 'Reorder job completed');
      } catch (err) {
        log.error({ jobId, err }, 'Reorder job failed');
        await mongoose.connection.collection('aijobs').updateOne(
          { _id: new mongoose.Types.ObjectId(jobId) },
          { $set: { status: 'failed', errorMessage: String(err) } },
        );
        throw err;
      }
    },
    { connection: REDIS_CONN, concurrency: 5 },
  );

  worker.on('error', err => log.error({ err }, 'Reorder worker error'));
  log.info('Reorder BullMQ worker started');
}

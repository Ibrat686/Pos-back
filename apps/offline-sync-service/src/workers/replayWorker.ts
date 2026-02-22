import { Worker, Queue } from 'bullmq';
import { createLogger } from '@pos/observability';
import { replayEvent } from '../services/replayService';

const log = createLogger({ service: 'offline-sync:replay-worker' });

const REDIS_CONN = {
  host: process.env.REDIS_HOST ?? 'localhost',
  port: parseInt(process.env.REDIS_PORT ?? '6379'),
};

export const replayQueue = new Queue('sync-replay-jobs', { connection: REDIS_CONN });

export function startReplayWorker(): void {
  const worker = new Worker(
    'sync-replay-jobs',
    async job => {
      const { eventId } = job.data as { eventId: string };
      await replayEvent(eventId);
    },
    { connection: REDIS_CONN, concurrency: 10 },
  );

  worker.on('error', err => log.error({ err }, 'Replay worker error'));
  log.info('Sync replay BullMQ worker started');
}

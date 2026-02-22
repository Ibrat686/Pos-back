import { Worker, Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import { QUEUES } from '@pos/shared';
import { createLogger } from '@pos/observability';
import { OutboxEvent } from './model';
import { publishEvent } from '../publisher';
import type { DomainEvent } from '@pos/shared';

// ─────────────────────────────────────────────
// Outbox Processor — BullMQ worker that reads
// pending OutboxEvents and publishes to RabbitMQ
// ─────────────────────────────────────────────

const log = createLogger({ service: 'event-bus:outbox-processor' });

const BATCH_SIZE = 50;
const MAX_ATTEMPTS = 5;

export interface OutboxProcessorOptions {
  redis: Redis;
  pollIntervalMs?: number;
  concurrency?: number;
}

/** Start the outbox processor BullMQ worker */
export function startOutboxProcessor(options: OutboxProcessorOptions): Worker {
  const queue = new Queue(QUEUES.OUTBOX_PUBLISHER, {
    connection: options.redis as never,
    defaultJobOptions: {
      removeOnComplete: 100,
      removeOnFail: 200,
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
    },
  });

  // Schedule repeating poll job if not already scheduled
  void queue.upsertJobScheduler(
    'outbox-poll',
    { every: options.pollIntervalMs ?? 2000 },
    { name: 'poll', data: {} },
  );

  const worker = new Worker(
    QUEUES.OUTBOX_PUBLISHER,
    async () => {
      await processOutboxBatch();
    },
    {
      connection: options.redis as never,
      concurrency: options.concurrency ?? 1,
    },
  );

  worker.on('failed', (job, err) => {
    log.error({ jobId: job?.id, err }, 'Outbox processor job failed');
  });

  log.info('Outbox processor started');
  return worker;
}

/** Process a batch of pending outbox events */
export async function processOutboxBatch(): Promise<void> {
  const pending = await OutboxEvent.find({ status: 'pending' })
    .sort({ createdAt: 1 })
    .limit(BATCH_SIZE)
    .exec();

  if (pending.length === 0) return;

  log.debug({ count: pending.length }, 'Processing outbox events');

  await Promise.allSettled(
    pending.map(async outboxEvent => {
      try {
        const domainEvent: DomainEvent = {
          id: outboxEvent.eventId,
          type: outboxEvent.eventType,
          tenantId: outboxEvent.tenantId,
          aggregateId: outboxEvent.aggregateId,
          aggregateType: outboxEvent.aggregateType,
          payload: outboxEvent.payload,
          occurredAt: outboxEvent.occurredAt,
          version: outboxEvent.version,
        };

        await publishEvent(domainEvent);

        await OutboxEvent.updateOne(
          { _id: outboxEvent._id },
          {
            $set: {
              status: 'published',
              publishedAt: new Date(),
            },
          },
        );

        log.debug({ eventId: outboxEvent.eventId }, 'Outbox event published');
      } catch (err) {
        const attempts = outboxEvent.attempts + 1;
        const newStatus = attempts >= MAX_ATTEMPTS ? 'failed' : 'pending';

        await OutboxEvent.updateOne(
          { _id: outboxEvent._id },
          {
            $set: {
              status: newStatus,
              attempts,
              lastAttemptAt: new Date(),
              error: err instanceof Error ? err.message : String(err),
            },
          },
        );

        log.warn(
          { eventId: outboxEvent.eventId, attempts, status: newStatus, err },
          'Outbox event publish failed',
        );
      }
    }),
  );
}

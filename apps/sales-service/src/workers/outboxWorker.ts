import { Worker, Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import { createLogger } from '@pos/observability';
import { SalesOutboxEvent } from '../models/OutboxEvent';
import { publishEvent } from '@pos/event-bus';
import type { DomainEvent, DomainEventType } from '@pos/shared';

const log = createLogger({ service: 'sales-service:outbox-worker' });

const QUEUE_NAME = 'outbox-publisher-sales';
const BATCH_SIZE = 50;
const MAX_ATTEMPTS = 5;

export function startSalesOutboxWorker(redis: Redis): Worker {
  const queue = new Queue(QUEUE_NAME, {
    connection: redis as never,
    defaultJobOptions: { removeOnComplete: 100, removeOnFail: 200 },
  });

  void queue.upsertJobScheduler(
    'sales-outbox-poll',
    { every: 2000 },
    { name: 'poll', data: {} },
  );

  const worker = new Worker(
    QUEUE_NAME,
    async () => {
      const pending = await SalesOutboxEvent.find({ status: 'pending' })
        .sort({ createdAt: 1 })
        .limit(BATCH_SIZE);

      await Promise.allSettled(
        pending.map(async evt => {
          try {
            const domainEvent: DomainEvent = {
              id: evt.eventId,
              type: evt.eventType as DomainEventType,
              tenantId: evt.tenantId,
              aggregateId: evt.aggregateId,
              aggregateType: evt.aggregateType,
              payload: evt.payload,
              occurredAt: evt.occurredAt,
              version: evt.version,
            };
            await publishEvent(domainEvent);
            await SalesOutboxEvent.updateOne(
              { _id: evt._id },
              { $set: { status: 'published', publishedAt: new Date() } },
            );
            log.debug({ eventId: evt.eventId }, 'Outbox event published');
          } catch (err) {
            const attempts = evt.attempts + 1;
            await SalesOutboxEvent.updateOne(
              { _id: evt._id },
              {
                $set: {
                  status: attempts >= MAX_ATTEMPTS ? 'failed' : 'pending',
                  attempts,
                  lastAttemptAt: new Date(),
                  error: err instanceof Error ? err.message : String(err),
                },
              },
            );
            log.warn({ eventId: evt.eventId, attempts, err }, 'Outbox publish failed');
          }
        }),
      );
    },
    { connection: redis as never, concurrency: 1 },
  );

  worker.on('failed', (job, err) =>
    log.error({ jobId: job?.id, err }, 'Outbox worker job failed'),
  );

  log.info('Sales outbox worker started');
  return worker;
}

import amqp from 'amqplib';
import { getChannel } from './connection';
import { createLogger } from '@pos/observability';

// ─────────────────────────────────────────────
// RabbitMQ Consumer — Manual ACK, DLQ on failure
// ─────────────────────────────────────────────

const log = createLogger({ service: 'event-bus:consumer' });

export type MessageHandler<T = unknown> = (
  payload: T,
  msg: amqp.ConsumeMessage,
  ack: () => void,
  nack: (requeue?: boolean) => void,
) => Promise<void>;

export interface ConsumerOptions {
  prefetch?: number;
  maxRetries?: number;
}

const RETRY_HEADER = 'x-retry-count';

/**
 * Subscribe to a queue with manual ACK.
 * On failure: retries up to maxRetries, then nacks to DLQ.
 */
export async function consume<T = unknown>(
  queueName: string,
  handler: MessageHandler<T>,
  options: ConsumerOptions = {},
): Promise<string> {
  const ch = await getChannel();
  const prefetch = options.prefetch ?? 10;
  const maxRetries = options.maxRetries ?? 3;

  ch.prefetch(prefetch);

  const { consumerTag } = await ch.consume(queueName, async msg => {
    if (!msg) return; // cancelled

    const retryCount = (msg.properties.headers?.[RETRY_HEADER] as number) ?? 0;

    let payload: T;
    try {
      payload = JSON.parse(msg.content.toString()) as T;
    } catch (err) {
      log.error({ err, queue: queueName }, 'Failed to parse message — sending to DLQ');
      ch.nack(msg, false, false);
      return;
    }

    const ack = () => ch.ack(msg);
    const nack = (requeue = false) => ch.nack(msg, false, requeue);

    try {
      await handler(payload, msg, ack, nack);
    } catch (err) {
      if (retryCount < maxRetries) {
        log.warn(
          { err, queue: queueName, retryCount: retryCount + 1 },
          'Message handler failed — requeueing with retry count',
        );
        // Republish with incremented retry count
        ch.publish(
          '',
          queueName,
          msg.content,
          {
            ...msg.properties,
            headers: {
              ...(msg.properties.headers ?? {}),
              [RETRY_HEADER]: retryCount + 1,
            },
          },
        );
        ch.ack(msg); // ack original, republished copy will be retried
      } else {
        log.error(
          { err, queue: queueName, retryCount },
          'Max retries exceeded — sending to DLQ',
        );
        ch.nack(msg, false, false); // DLQ
      }
    }
  });

  log.info({ queue: queueName, consumerTag }, 'Consumer registered');
  return consumerTag;
}

/** Cancel a consumer by tag */
export async function cancelConsumer(consumerTag: string): Promise<void> {
  const ch = await getChannel();
  await ch.cancel(consumerTag);
  log.info({ consumerTag }, 'Consumer cancelled');
}

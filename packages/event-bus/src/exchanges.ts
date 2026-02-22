import amqp from 'amqplib';
import { EXCHANGES, ROUTING_KEYS } from '@pos/shared';
import { getChannel } from './connection';
import { createLogger } from '@pos/observability';

// ─────────────────────────────────────────────
// Exchange + Queue Topology Setup
// ─────────────────────────────────────────────

const log = createLogger({ service: 'event-bus' });

export const QUEUE_DEFS = {
  // Analytics consumes sales + inventory events
  'analytics.sales': {
    exchange: EXCHANGES.SALES,
    routingKeys: [ROUTING_KEYS.ORDER_PAID, ROUTING_KEYS.ORDER_REFUNDED, ROUTING_KEYS.ORDER_CANCELLED],
  },
  'analytics.inventory': {
    exchange: EXCHANGES.INVENTORY,
    routingKeys: [ROUTING_KEYS.STOCK_UPDATED, ROUTING_KEYS.STOCK_LOW],
  },
  // Inventory consumes sales events to decrement stock
  'inventory.sales': {
    exchange: EXCHANGES.SALES,
    routingKeys: [ROUTING_KEYS.ORDER_PAID, ROUTING_KEYS.ORDER_REFUNDED],
  },
  // Notification service
  'notifications.all': {
    exchange: EXCHANGES.SALES,
    routingKeys: [ROUTING_KEYS.ORDER_PAID, ROUTING_KEYS.STOCK_LOW],
  },
  // Sync events
  'sync.events': {
    exchange: EXCHANGES.SYNC,
    routingKeys: [ROUTING_KEYS.SYNC_PUSH, ROUTING_KEYS.SYNC_CONFLICT],
  },
} as const;

/** Assert all exchanges and queues — call on service startup */
export async function setupTopology(): Promise<void> {
  const ch = await getChannel();

  // ── Declare exchanges (topic, durable) ──
  for (const exchange of Object.values(EXCHANGES)) {
    await ch.assertExchange(exchange, 'topic', { durable: true });
    log.debug({ exchange }, 'Exchange asserted');
  }

  // ── Dead letter exchange ──
  await ch.assertExchange('pos.dlx', 'topic', { durable: true });

  // ── Declare queues + bindings ──
  for (const [queueName, def] of Object.entries(QUEUE_DEFS)) {
    const dlqName = `${queueName}.dlq`;

    // DLQ
    await ch.assertQueue(dlqName, { durable: true });
    await ch.bindQueue(dlqName, 'pos.dlx', queueName);

    // Main queue with DLX
    await ch.assertQueue(queueName, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': 'pos.dlx',
        'x-dead-letter-routing-key': queueName,
        'x-message-ttl': 86400000, // 24h before DLQ
      },
    });

    // Bind to routing keys
    for (const rk of def.routingKeys) {
      await ch.bindQueue(queueName, def.exchange, rk);
      log.debug({ queueName, exchange: def.exchange, routingKey: rk }, 'Queue bound');
    }
  }

  log.info('RabbitMQ topology setup complete');
}

/** Get the amqplib channel (for advanced use) */
export async function getAmqpChannel(): Promise<amqp.Channel> {
  return getChannel();
}

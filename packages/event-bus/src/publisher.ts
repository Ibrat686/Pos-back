import type { DomainEvent, DomainEventType } from '@pos/shared';
import { EXCHANGES } from '@pos/shared';
import { getChannel } from './connection';
import { createLogger } from '@pos/observability';

// ─────────────────────────────────────────────
// RabbitMQ Publisher — Exchange publish + confirms
// ─────────────────────────────────────────────

const log = createLogger({ service: 'event-bus:publisher' });

const EVENT_EXCHANGE_MAP: Record<DomainEventType, string> = {
  'order.paid': EXCHANGES.SALES,
  'order.refunded': EXCHANGES.SALES,
  'order.cancelled': EXCHANGES.SALES,
  'stock.updated': EXCHANGES.INVENTORY,
  'stock.low': EXCHANGES.INVENTORY,
  'purchase_order.created': EXCHANGES.INVENTORY,
  'purchase_order.approved': EXCHANGES.INVENTORY,
  'sync.push': EXCHANGES.SYNC,
  'sync.conflict': EXCHANGES.SYNC,
};

export interface PublishOptions {
  persistent?: boolean;
  headers?: Record<string, unknown>;
}

/** Publish a domain event to the appropriate exchange */
export async function publishEvent<T>(
  event: DomainEvent<T>,
  options: PublishOptions = {},
): Promise<void> {
  const ch = await getChannel();
  const exchange = EVENT_EXCHANGE_MAP[event.type];

  if (!exchange) {
    log.warn({ eventType: event.type }, 'No exchange mapping for event type — skipping');
    return;
  }

  const payload = Buffer.from(JSON.stringify(event));
  const props: Record<string, unknown> = {
    contentType: 'application/json',
    persistent: options.persistent ?? true,
    messageId: event.id,
    timestamp: event.occurredAt.getTime(),
    headers: {
      tenantId: event.tenantId,
      version: event.version,
      ...(options.headers ?? {}),
    },
  };

  const published = ch.publish(exchange, event.type, payload, props);

  if (!published) {
    log.warn({ eventId: event.id, exchange, routingKey: event.type }, 'Publish backpressure — channel buffer full');
    // Wait for drain
    await new Promise<void>(resolve => ch.once('drain', resolve));
  }

  log.debug({ eventId: event.id, exchange, routingKey: event.type }, 'Event published');
}

/** Publish a raw message to an exchange with a routing key */
export async function publishRaw(
  exchange: string,
  routingKey: string,
  payload: Buffer,
  options: PublishOptions = {},
): Promise<void> {
  const ch = await getChannel();
  ch.publish(exchange, routingKey, payload, {
    contentType: 'application/json',
    persistent: options.persistent ?? true,
    headers: options.headers ?? {},
  });
}

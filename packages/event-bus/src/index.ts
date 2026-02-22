// ─────────────────────────────────────────────
// @pos/event-bus — Public API
// ─────────────────────────────────────────────

// Connection
export { connect, closeConnection, getChannel } from './connection';

// Publisher
export { publishEvent, publishRaw } from './publisher';
export type { PublishOptions } from './publisher';

// Consumer
export { consume, cancelConsumer } from './consumer';
export type { MessageHandler, ConsumerOptions } from './consumer';

// Exchanges + Topology
export { setupTopology, QUEUE_DEFS, getAmqpChannel } from './exchanges';

// Outbox
export { OutboxEvent, buildOutboxEvent } from './outbox/model';
export type { IOutboxEvent } from './outbox/model';
export { startOutboxProcessor, processOutboxBatch } from './outbox/processor';
export type { OutboxProcessorOptions } from './outbox/processor';

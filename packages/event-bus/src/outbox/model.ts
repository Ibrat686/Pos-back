import { Schema, model, type Document, type Types } from 'mongoose';
import type { DomainEventType } from '@pos/shared';

// ─────────────────────────────────────────────
// OutboxEvent — Transactional Outbox Model
// Each service creates these in the same DB transaction as
// the business entity, then the outbox processor publishes them
// ─────────────────────────────────────────────

export interface IOutboxEvent extends Document {
  _id: Types.ObjectId;
  eventId: string;
  eventType: DomainEventType;
  aggregateId: string;
  aggregateType: string;
  tenantId: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'published' | 'failed';
  attempts: number;
  lastAttemptAt?: Date;
  publishedAt?: Date;
  error?: string;
  occurredAt: Date;
  version: number;
  createdAt: Date;
}

const OutboxEventSchema = new Schema<IOutboxEvent>(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    eventType: { type: String, required: true },
    aggregateId: { type: String, required: true },
    aggregateType: { type: String, required: true },
    tenantId: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    status: {
      type: String,
      enum: ['pending', 'published', 'failed'],
      default: 'pending',
      index: true,
    },
    attempts: { type: Number, default: 0 },
    lastAttemptAt: { type: Date },
    publishedAt: { type: Date },
    error: { type: String },
    occurredAt: { type: Date, required: true },
    version: { type: Number, required: true, default: 1 },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'outboxEvents',
  },
);

// Compound index for efficient polling
OutboxEventSchema.index({ status: 1, createdAt: 1 });
OutboxEventSchema.index({ tenantId: 1, status: 1 });

export const OutboxEvent = model<IOutboxEvent>('OutboxEvent', OutboxEventSchema);

/** Helper to create an outbox event record */
export function buildOutboxEvent(params: {
  eventId: string;
  eventType: DomainEventType;
  aggregateId: string;
  aggregateType: string;
  tenantId: string;
  payload: Record<string, unknown>;
  version?: number;
}): Partial<IOutboxEvent> {
  return {
    eventId: params.eventId,
    eventType: params.eventType,
    aggregateId: params.aggregateId,
    aggregateType: params.aggregateType,
    tenantId: params.tenantId,
    payload: params.payload,
    status: 'pending',
    attempts: 0,
    occurredAt: new Date(),
    version: params.version ?? 1,
  };
}

import { Schema, model, type Document } from 'mongoose';

export interface ISalesOutboxEvent extends Document {
  eventId: string;
  eventType: string;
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

const SalesOutboxSchema = new Schema<ISalesOutboxEvent>(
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
    version: { type: Number, default: 1 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'outboxEvents' },
);

SalesOutboxSchema.index({ status: 1, createdAt: 1 });

export const SalesOutboxEvent = model<ISalesOutboxEvent>('SalesOutboxEvent', SalesOutboxSchema);

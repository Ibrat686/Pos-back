import { Schema, model, type Document } from 'mongoose';

export interface ISyncEvent extends Document {
  tenantId: string;
  branchId: string;
  deviceId: string;
  type: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  clientTs: Date;
  serverTs: Date;
  seq: number;           // monotonically increasing per (tenantId, branchId)
  status: 'pending' | 'replayed' | 'conflict' | 'failed';
  conflictNote?: string;
}

const SyncEventSchema = new Schema<ISyncEvent>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true },
    deviceId: { type: String, required: true },
    type: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    idempotencyKey: { type: String, required: true },
    clientTs: { type: Date, required: true },
    serverTs: { type: Date, default: Date.now },
    seq: { type: Number, required: true },
    status: { type: String, enum: ['pending', 'replayed', 'conflict', 'failed'], default: 'pending' },
    conflictNote: String,
  },
  { timestamps: false },
);

SyncEventSchema.index({ tenantId: 1, branchId: 1, idempotencyKey: 1 }, { unique: true });
SyncEventSchema.index({ tenantId: 1, branchId: 1, seq: 1 });

export const SyncEvent = model<ISyncEvent>('SyncEvent', SyncEventSchema);

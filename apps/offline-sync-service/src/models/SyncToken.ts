import { Schema, model, type Document } from 'mongoose';

export interface ISyncToken extends Document {
  tenantId: string;
  branchId: string;
  deviceId: string;
  lastSeq: number;
  lastSyncAt: Date;
}

const SyncTokenSchema = new Schema<ISyncToken>(
  {
    tenantId: { type: String, required: true },
    branchId: { type: String, required: true },
    deviceId: { type: String, required: true },
    lastSeq: { type: Number, default: 0 },
    lastSyncAt: { type: Date, default: Date.now },
  },
  { timestamps: false },
);

SyncTokenSchema.index({ tenantId: 1, branchId: 1, deviceId: 1 }, { unique: true });

export const SyncToken = model<ISyncToken>('SyncToken', SyncTokenSchema);

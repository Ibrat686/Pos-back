import { Schema, model, type Document } from 'mongoose';

export interface IRefreshToken extends Document {
  userId: string;
  tenantId: string;
  token: string;
  deviceId?: string;
  deviceName?: string;
  expiresAt: Date;
  revokedAt?: Date;
  isRevoked: boolean;
  createdAt: Date;
}

const RefreshTokenSchema = new Schema<IRefreshToken>(
  {
    userId: { type: String, required: true, index: true },
    tenantId: { type: String, required: true },
    token: { type: String, required: true, unique: true, index: true },
    deviceId: { type: String },
    deviceName: { type: String },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    revokedAt: { type: Date },
    isRevoked: { type: Boolean, default: false, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

RefreshTokenSchema.index({ userId: 1, isRevoked: 1 });
RefreshTokenSchema.index({ token: 1, isRevoked: 1 });

export const RefreshToken = model<IRefreshToken>('RefreshToken', RefreshTokenSchema);

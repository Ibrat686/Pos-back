import { Schema, model, type Document } from 'mongoose';

export interface ITenantSettings {
  requireShift: boolean;
  timezone: string;
  currency: string;
  taxInclusive: boolean;
  receiptFooter?: string;
}

export interface ITenant extends Document {
  name: string;
  slug: string;
  plan: 'starter' | 'pro' | 'enterprise';
  status: 'active' | 'suspended' | 'trial';
  settings: ITenantSettings;
  adminEmail: string;
  usageCounters: { branchCount: number; userCount: number };
  createdAt: Date;
  updatedAt: Date;
}

const TenantSchema = new Schema<ITenant>(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    plan: { type: String, enum: ['starter', 'pro', 'enterprise'], default: 'starter' },
    status: { type: String, enum: ['active', 'suspended', 'trial'], default: 'trial' },
    settings: {
      requireShift: { type: Boolean, default: false },
      timezone: { type: String, default: 'UTC' },
      currency: { type: String, default: 'USD' },
      taxInclusive: { type: Boolean, default: false },
      receiptFooter: { type: String },
    },
    adminEmail: { type: String, required: true },
    usageCounters: {
      branchCount: { type: Number, default: 0 },
      userCount: { type: Number, default: 0 },
    },
  },
  { timestamps: true },
);

TenantSchema.index({ slug: 1 });
TenantSchema.index({ status: 1 });

export const Tenant = model<ITenant>('Tenant', TenantSchema);

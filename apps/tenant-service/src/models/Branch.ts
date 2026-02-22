import { Schema, model, type Document } from 'mongoose';

export interface IBranch extends Document {
  tenantId: string;
  name: string;
  address?: string;
  phone?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BranchSchema = new Schema<IBranch>(
  {
    tenantId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    address: { type: String },
    phone: { type: String },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

BranchSchema.index({ tenantId: 1, name: 1 });

export const Branch = model<IBranch>('Branch', BranchSchema);

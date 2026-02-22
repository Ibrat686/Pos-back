import { Schema, model, type Document } from 'mongoose';
import type { UserRole } from '@pos/shared';

export interface IUser extends Document {
  tenantId: string;
  email: string;
  passwordHash: string;
  name: string;
  role: UserRole;
  branchIds: string[];
  isActive: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    tenantId: { type: String, required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    name: { type: String, required: true },
    role: {
      type: String,
      enum: ['super_admin', 'tenant_admin', 'manager', 'cashier', 'analyst'],
      required: true,
    },
    branchIds: [{ type: String }],
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
  },
  { timestamps: true },
);

UserSchema.index({ tenantId: 1, email: 1 }, { unique: true });
UserSchema.index({ tenantId: 1, isActive: 1 });

export const User = model<IUser>('User', UserSchema);

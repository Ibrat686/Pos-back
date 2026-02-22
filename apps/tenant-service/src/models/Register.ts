import { Schema, model, type Document } from 'mongoose';

export interface IRegister extends Document {
  tenantId: string;
  branchId: string;
  name: string;
  isActive: boolean;
  createdAt: Date;
}

const RegisterSchema = new Schema<IRegister>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

RegisterSchema.index({ tenantId: 1, branchId: 1 });

export const Register = model<IRegister>('Register', RegisterSchema);

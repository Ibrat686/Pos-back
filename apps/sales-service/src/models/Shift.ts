import { Schema, model, type Document } from 'mongoose';

export interface IShift extends Document {
  tenantId: string;
  branchId: string;
  registerId?: string;
  cashierId: string;
  openedAt: Date;
  closedAt?: Date;
  openingCash: number;
  closingCash?: number;
  expectedCash?: number;
  variance?: number;
  isOpen: boolean;
  orderCount: number;
  totalSales: number;
  createdAt: Date;
  updatedAt: Date;
}

const ShiftSchema = new Schema<IShift>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true },
    registerId: { type: String },
    cashierId: { type: String, required: true },
    openedAt: { type: Date, required: true, default: Date.now },
    closedAt: { type: Date },
    openingCash: { type: Number, required: true, default: 0 },
    closingCash: { type: Number },
    expectedCash: { type: Number },
    variance: { type: Number },
    isOpen: { type: Boolean, default: true },
    orderCount: { type: Number, default: 0 },
    totalSales: { type: Number, default: 0 },
  },
  { timestamps: true },
);

ShiftSchema.index({ tenantId: 1, cashierId: 1, isOpen: 1 });
ShiftSchema.index({ tenantId: 1, branchId: 1, isOpen: 1 });

export const Shift = model<IShift>('Shift', ShiftSchema);

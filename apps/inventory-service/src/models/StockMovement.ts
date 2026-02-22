import { Schema, model, type Document } from 'mongoose';

export type MovementType =
  | 'sale'
  | 'return'
  | 'purchase'
  | 'adjustment'
  | 'transfer_in'
  | 'transfer_out'
  | 'write_off';

export interface IStockMovement extends Document {
  tenantId: string;
  branchId: string;
  productId: string;
  type: MovementType;
  qty: number;
  referenceId?: string;
  referenceType?: string;
  note?: string;
  createdBy: string;
  createdAt: Date;
}

const StockMovementSchema = new Schema<IStockMovement>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true },
    productId: { type: String, required: true },
    type: {
      type: String,
      enum: ['sale', 'return', 'purchase', 'adjustment', 'transfer_in', 'transfer_out', 'write_off'],
      required: true,
    },
    qty: { type: Number, required: true },
    referenceId: { type: String },
    referenceType: { type: String },
    note: { type: String },
    createdBy: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

StockMovementSchema.index({ tenantId: 1, branchId: 1, productId: 1, createdAt: -1 });
StockMovementSchema.index({ tenantId: 1, referenceId: 1 });

export const StockMovement = model<IStockMovement>('StockMovement', StockMovementSchema);

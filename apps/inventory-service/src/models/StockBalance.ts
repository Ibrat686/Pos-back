import { Schema, model, type Document } from 'mongoose';

export interface IStockBalance extends Document {
  tenantId: string;
  branchId: string;
  productId: string;
  qty: number;
  reservedQty: number;
  updatedAt: Date;
}

const StockBalanceSchema = new Schema<IStockBalance>(
  {
    tenantId: { type: String, required: true },
    branchId: { type: String, required: true },
    productId: { type: String, required: true },
    qty: { type: Number, default: 0 },
    reservedQty: { type: Number, default: 0 },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: false },
);

StockBalanceSchema.index({ tenantId: 1, branchId: 1, productId: 1 }, { unique: true });
StockBalanceSchema.index({ tenantId: 1, branchId: 1 });

export const StockBalance = model<IStockBalance>('StockBalance', StockBalanceSchema);

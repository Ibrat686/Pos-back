import { Schema, model, type Document } from 'mongoose';

export interface ISalesSummary extends Document {
  tenantId: string;
  branchId: string;
  date: string;        // YYYY-MM-DD
  orderCount: number;
  revenue: number;
  taxTotal: number;
  discountTotal: number;
  avgOrderValue: number;
  refundCount: number;
  refundAmount: number;
  updatedAt: Date;
}

const SalesSummarySchema = new Schema<ISalesSummary>(
  {
    tenantId: { type: String, required: true },
    branchId: { type: String, required: true },
    date: { type: String, required: true },
    orderCount: { type: Number, default: 0 },
    revenue: { type: Number, default: 0 },
    taxTotal: { type: Number, default: 0 },
    discountTotal: { type: Number, default: 0 },
    avgOrderValue: { type: Number, default: 0 },
    refundCount: { type: Number, default: 0 },
    refundAmount: { type: Number, default: 0 },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: false },
);

SalesSummarySchema.index({ tenantId: 1, branchId: 1, date: 1 }, { unique: true });
SalesSummarySchema.index({ tenantId: 1, date: -1 });

export const SalesSummary = model<ISalesSummary>('SalesSummary', SalesSummarySchema);

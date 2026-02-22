import { Schema, model, type Document } from 'mongoose';

export interface IOrderItem {
  productId: string;
  sku: string;
  name: string;
  qty: number;
  unitPrice: number;
  discount: number;
  taxRate: number;
  lineTotal: number;
}

export interface IOrder extends Document {
  tenantId: string;
  branchId: string;
  registerId?: string;
  shiftId?: string;
  cashierId: string;
  status: 'draft' | 'pending' | 'paid' | 'refunded' | 'cancelled';
  items: IOrderItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  paymentMethod: 'cash' | 'card' | 'transfer' | 'mixed';
  paymentSplits?: Array<{ method: string; amount: number }>;
  paidAt?: Date;
  refundedOrderId?: string;
  originalOrderId?: string;
  idempotencyKey: string;
  receiptNumber?: string;
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: String, required: true },
    sku: { type: String, required: true },
    name: { type: String, required: true },
    qty: { type: Number, required: true },
    unitPrice: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    taxRate: { type: Number, default: 0 },
    lineTotal: { type: Number, required: true },
  },
  { _id: false },
);

const OrderSchema = new Schema<IOrder>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true },
    registerId: { type: String },
    shiftId: { type: String },
    cashierId: { type: String, required: true },
    status: {
      type: String,
      enum: ['draft', 'pending', 'paid', 'refunded', 'cancelled'],
      default: 'pending',
    },
    items: [OrderItemSchema],
    subtotal: { type: Number, required: true },
    discountTotal: { type: Number, default: 0 },
    taxTotal: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true },
    paymentMethod: {
      type: String,
      enum: ['cash', 'card', 'transfer', 'mixed'],
      required: true,
    },
    paymentSplits: [{ method: String, amount: Number }],
    paidAt: { type: Date },
    refundedOrderId: { type: String },
    originalOrderId: { type: String },
    idempotencyKey: { type: String, required: true },
    receiptNumber: { type: String },
    note: { type: String },
  },
  { timestamps: true },
);

OrderSchema.index({ tenantId: 1, idempotencyKey: 1 }, { unique: true });
OrderSchema.index({ tenantId: 1, branchId: 1, createdAt: -1 });
OrderSchema.index({ tenantId: 1, shiftId: 1 });
OrderSchema.index({ tenantId: 1, status: 1 });

export const Order = model<IOrder>('Order', OrderSchema);

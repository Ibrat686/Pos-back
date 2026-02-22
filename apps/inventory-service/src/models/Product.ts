import { Schema, model, type Document } from 'mongoose';

export interface IProduct extends Document {
  tenantId: string;
  sku: string;
  barcode?: string;
  name: string;
  categoryId?: string;
  price: number;
  costPrice: number;
  taxRate: number;
  unit: string;
  reorderPoint?: number;
  reorderQty?: number;
  supplierId?: string;
  imageUrl?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<IProduct>(
  {
    tenantId: { type: String, required: true, index: true },
    sku: { type: String, required: true },
    barcode: { type: String },
    name: { type: String, required: true },
    categoryId: { type: String },
    price: { type: Number, required: true, default: 0 },
    costPrice: { type: Number, default: 0 },
    taxRate: { type: Number, default: 0 },
    unit: { type: String, default: 'pcs' },
    reorderPoint: { type: Number },
    reorderQty: { type: Number },
    supplierId: { type: String },
    imageUrl: { type: String },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

ProductSchema.index({ tenantId: 1, sku: 1 }, { unique: true });
ProductSchema.index({ tenantId: 1, isActive: 1 });
ProductSchema.index({ tenantId: 1, categoryId: 1 });
ProductSchema.index({ tenantId: 1, name: 'text' });

export const Product = model<IProduct>('Product', ProductSchema);

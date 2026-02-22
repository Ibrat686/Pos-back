import { Product } from '../models/Product';
import { NotFoundError, ConflictError } from '@pos/shared';

export async function createProduct(params: {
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
}) {
  const existing = await Product.findOne({ tenantId: params.tenantId, sku: params.sku });
  if (existing) throw new ConflictError(`Product with SKU "${params.sku}" already exists`);
  return Product.create(params);
}

export async function getProduct(productId: string, tenantId: string) {
  const product = await Product.findOne({ _id: productId, tenantId });
  if (!product) throw new NotFoundError('Product', productId);
  return product;
}

export async function listProducts(params: {
  tenantId: string;
  categoryId?: string;
  search?: string;
  isActive?: boolean;
  page?: number;
  limit?: number;
}) {
  const page = params.page ?? 1;
  const limit = Math.min(params.limit ?? 20, 100);
  const skip = (page - 1) * limit;

  const query: Record<string, unknown> = { tenantId: params.tenantId };
  if (params.categoryId) query.categoryId = params.categoryId;
  if (params.isActive !== undefined) query.isActive = params.isActive;
  if (params.search) query.$text = { $search: params.search };

  const [data, total] = await Promise.all([
    Product.find(query).sort({ name: 1 }).skip(skip).limit(limit),
    Product.countDocuments(query),
  ]);

  return { data, total, page, limit, hasMore: page * limit < total };
}

export async function updateProduct(
  productId: string,
  tenantId: string,
  updates: Partial<{
    name: string;
    price: number;
    costPrice: number;
    taxRate: number;
    isActive: boolean;
    reorderPoint: number;
    reorderQty: number;
    imageUrl: string;
  }>,
) {
  const product = await Product.findOneAndUpdate(
    { _id: productId, tenantId },
    { $set: updates },
    { new: true },
  );
  if (!product) throw new NotFoundError('Product', productId);
  return product;
}

export async function getProductsBySku(tenantId: string, skus: string[]) {
  return Product.find({ tenantId, sku: { $in: skus } });
}

export async function getProductsByIds(tenantId: string, ids: string[]) {
  return Product.find({ tenantId, _id: { $in: ids } });
}

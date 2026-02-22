import mongoose from 'mongoose';
import { StockMovement } from '../models/StockMovement';
import { StockBalance } from '../models/StockBalance';
import { Product } from '../models/Product';
import { NotFoundError, ValidationError } from '@pos/shared';
import type { MovementType } from '../models/StockMovement';

/** Apply a stock movement and update balance atomically */
export async function applyStockMovement(params: {
  tenantId: string;
  branchId: string;
  productId: string;
  type: MovementType;
  qty: number;
  referenceId?: string;
  referenceType?: string;
  note?: string;
  createdBy: string;
  allowNegative?: boolean;
}) {
  const product = await Product.findOne({ _id: params.productId, tenantId: params.tenantId });
  if (!product) throw new NotFoundError('Product', params.productId);

  const session = await mongoose.startSession();
  let movement;

  try {
    session.startTransaction();

    [movement] = await StockMovement.create(
      [
        {
          tenantId: params.tenantId,
          branchId: params.branchId,
          productId: params.productId,
          type: params.type,
          qty: params.qty,
          referenceId: params.referenceId,
          referenceType: params.referenceType,
          note: params.note,
          createdBy: params.createdBy,
        },
      ],
      { session },
    );

    const balance = await StockBalance.findOneAndUpdate(
      { tenantId: params.tenantId, branchId: params.branchId, productId: params.productId },
      { $inc: { qty: params.qty }, $set: { updatedAt: new Date() } },
      { upsert: true, new: true, session },
    );

    if (!params.allowNegative && balance.qty < 0) {
      await session.abortTransaction();
      throw new ValidationError(`Insufficient stock for product: ${params.productId}`);
    }

    await session.commitTransaction();
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }

  return movement;
}

export async function getStockBalance(tenantId: string, branchId: string, productId: string) {
  return (
    (await StockBalance.findOne({ tenantId, branchId, productId })) ?? {
      tenantId,
      branchId,
      productId,
      qty: 0,
      reservedQty: 0,
    }
  );
}

export async function listStockBalances(params: {
  tenantId: string;
  branchId?: string;
  lowStockOnly?: boolean;
  productIds?: string[];
}) {
  const query: Record<string, unknown> = { tenantId: params.tenantId };
  if (params.branchId) query.branchId = params.branchId;
  if (params.productIds?.length) query.productId = { $in: params.productIds };

  let balances = await StockBalance.find(query).lean();

  if (params.lowStockOnly) {
    const products = await Product.find({ tenantId: params.tenantId })
      .select('_id reorderPoint')
      .lean();
    const reorderMap = new Map(
      products.map(p => [p._id.toString(), p.reorderPoint ?? 0]),
    );
    balances = balances.filter(b => b.qty <= (reorderMap.get(b.productId) ?? 0));
  }

  return balances;
}

/** Recalculate balance from movements (repair / audit function) */
export async function recalculateBalance(
  tenantId: string,
  branchId: string,
  productId: string,
): Promise<number> {
  const agg = await StockMovement.aggregate([
    { $match: { tenantId, branchId, productId } },
    { $group: { _id: null, totalQty: { $sum: '$qty' } } },
  ]);
  const totalQty = (agg[0]?.totalQty as number) ?? 0;

  await StockBalance.findOneAndUpdate(
    { tenantId, branchId, productId },
    { $set: { qty: totalQty, updatedAt: new Date() } },
    { upsert: true },
  );

  return totalQty;
}

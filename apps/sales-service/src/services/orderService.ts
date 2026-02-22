import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import { Order } from '../models/Order';
import { Shift } from '../models/Shift';
import { SalesOutboxEvent } from '../models/OutboxEvent';
import {
  NotFoundError,
  ConflictError,
  TenantIsolationError,
  ValidationError,
} from '@pos/shared';

export interface CreateOrderParams {
  tenantId: string;
  branchId: string;
  registerId?: string;
  shiftId?: string;
  cashierId: string;
  items: Array<{
    productId: string;
    sku: string;
    name: string;
    qty: number;
    unitPrice: number;
    discount?: number;
    taxRate?: number;
  }>;
  paymentMethod: 'cash' | 'card' | 'transfer' | 'mixed';
  paymentSplits?: Array<{ method: 'cash' | 'card' | 'transfer'; amount: number }>;
  note?: string;
  idempotencyKey: string;
}

export async function createOrder(params: CreateOrderParams) {
  // Idempotency: return existing order if key already used
  const existing = await Order.findOne({
    tenantId: params.tenantId,
    idempotencyKey: params.idempotencyKey,
  });
  if (existing) return existing;

  // Compute totals
  let subtotal = 0;
  let discountTotal = 0;
  let taxTotal = 0;

  const items = params.items.map(item => {
    const discount = item.discount ?? 0;
    const taxRate = item.taxRate ?? 0;
    const lineTotal = (item.unitPrice - discount) * item.qty;
    const lineTax = lineTotal * taxRate;
    subtotal += lineTotal;
    discountTotal += discount * item.qty;
    taxTotal += lineTax;
    return {
      productId: item.productId,
      sku: item.sku,
      name: item.name,
      qty: item.qty,
      unitPrice: item.unitPrice,
      discount,
      taxRate,
      lineTotal,
    };
  });

  const grandTotal = subtotal + taxTotal;

  // Validate mixed payment
  if (params.paymentMethod === 'mixed') {
    const splitTotal = (params.paymentSplits ?? []).reduce((s, p) => s + p.amount, 0);
    if (Math.abs(splitTotal - grandTotal) > 1) {
      throw new ValidationError(
        `Payment splits (${splitTotal}) must equal grand total (${grandTotal})`,
      );
    }
  }

  const session = await mongoose.startSession();
  let order;
  try {
    session.startTransaction();

    [order] = await Order.create(
      [
        {
          tenantId: params.tenantId,
          branchId: params.branchId,
          registerId: params.registerId,
          shiftId: params.shiftId,
          cashierId: params.cashierId,
          status: 'paid',
          items,
          subtotal,
          discountTotal,
          taxTotal,
          grandTotal,
          paymentMethod: params.paymentMethod,
          paymentSplits: params.paymentSplits,
          paidAt: new Date(),
          idempotencyKey: params.idempotencyKey,
          note: params.note,
        },
      ],
      { session },
    );

    await SalesOutboxEvent.create(
      [
        {
          eventId: randomUUID(),
          eventType: 'order.paid',
          aggregateId: order._id.toString(),
          aggregateType: 'Order',
          tenantId: params.tenantId,
          payload: {
            orderId: order._id.toString(),
            tenantId: params.tenantId,
            branchId: params.branchId,
            cashierId: params.cashierId,
            items: items.map(i => ({ productId: i.productId, qty: i.qty })),
            grandTotal,
            paidAt: order.paidAt,
          },
          occurredAt: new Date(),
          version: 1,
        },
      ],
      { session },
    );

    if (params.shiftId) {
      await Shift.updateOne(
        { _id: params.shiftId, tenantId: params.tenantId },
        { $inc: { orderCount: 1, totalSales: grandTotal } },
        { session },
      );
    }

    await session.commitTransaction();
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }

  return order;
}

export async function getOrder(orderId: string, tenantId: string) {
  const order = await Order.findById(orderId);
  if (!order) throw new NotFoundError('Order', orderId);
  if (order.tenantId !== tenantId) throw new TenantIsolationError();
  return order;
}

export async function listOrders(params: {
  tenantId: string;
  branchId?: string;
  shiftId?: string;
  cashierId?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  const page = params.page ?? 1;
  const limit = Math.min(params.limit ?? 20, 100);
  const skip = (page - 1) * limit;

  const query: Record<string, unknown> = { tenantId: params.tenantId };
  if (params.branchId) query.branchId = params.branchId;
  if (params.shiftId) query.shiftId = params.shiftId;
  if (params.cashierId) query.cashierId = params.cashierId;
  if (params.status) query.status = params.status;

  const [data, total] = await Promise.all([
    Order.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(query),
  ]);
  return { data, total, page, limit, hasMore: page * limit < total };
}

export async function refundOrder(params: {
  orderId: string;
  tenantId: string;
  cashierId: string;
  reason?: string;
  idempotencyKey: string;
}) {
  // Idempotency
  const existingRefund = await Order.findOne({
    tenantId: params.tenantId,
    idempotencyKey: params.idempotencyKey,
  });
  if (existingRefund) return existingRefund;

  const original = await Order.findById(params.orderId);
  if (!original) throw new NotFoundError('Order', params.orderId);
  if (original.tenantId !== params.tenantId) throw new TenantIsolationError();
  if (original.status !== 'paid') {
    throw new ConflictError(`Cannot refund order with status: ${original.status}`);
  }
  if (original.refundedOrderId) {
    throw new ConflictError('Order already has a refund');
  }

  const session = await mongoose.startSession();
  let refundOrder;
  try {
    session.startTransaction();

    [refundOrder] = await Order.create(
      [
        {
          tenantId: params.tenantId,
          branchId: original.branchId,
          shiftId: original.shiftId,
          cashierId: params.cashierId,
          status: 'refunded',
          items: original.items.map(i => ({
            productId: i.productId,
            sku: i.sku,
            name: i.name,
            unitPrice: i.unitPrice,
            discount: i.discount,
            taxRate: i.taxRate,
            qty: -i.qty,
            lineTotal: -i.lineTotal,
          })),
          subtotal: -original.subtotal,
          discountTotal: -original.discountTotal,
          taxTotal: -original.taxTotal,
          grandTotal: -original.grandTotal,
          paymentMethod: original.paymentMethod,
          refundedOrderId: original._id.toString(),
          idempotencyKey: params.idempotencyKey,
          note: params.reason,
        },
      ],
      { session },
    );

    await Order.updateOne(
      { _id: original._id },
      { status: 'refunded', originalOrderId: refundOrder._id.toString() },
      { session },
    );

    await SalesOutboxEvent.create(
      [
        {
          eventId: randomUUID(),
          eventType: 'order.refunded',
          aggregateId: original._id.toString(),
          aggregateType: 'Order',
          tenantId: params.tenantId,
          payload: {
            orderId: original._id.toString(),
            refundOrderId: refundOrder._id.toString(),
            tenantId: params.tenantId,
            branchId: original.branchId,
            cashierId: params.cashierId,
            items: original.items.map(i => ({ productId: i.productId, qty: i.qty })),
            grandTotal: original.grandTotal,
          },
          occurredAt: new Date(),
          version: 1,
        },
      ],
      { session },
    );

    await session.commitTransaction();
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }

  return refundOrder;
}

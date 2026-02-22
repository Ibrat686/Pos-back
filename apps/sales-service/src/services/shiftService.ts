import { Shift } from '../models/Shift';
import { ConflictError, NotFoundError, TenantIsolationError } from '@pos/shared';

export async function openShift(params: {
  tenantId: string;
  branchId: string;
  registerId?: string;
  cashierId: string;
  openingCash: number;
}) {
  const existing = await Shift.findOne({
    tenantId: params.tenantId,
    branchId: params.branchId,
    cashierId: params.cashierId,
    isOpen: true,
  });
  if (existing) throw new ConflictError('Cashier already has an open shift in this branch');

  return Shift.create({
    tenantId: params.tenantId,
    branchId: params.branchId,
    registerId: params.registerId,
    cashierId: params.cashierId,
    openedAt: new Date(),
    openingCash: params.openingCash,
    isOpen: true,
    orderCount: 0,
    totalSales: 0,
  });
}

export async function closeShift(params: {
  shiftId: string;
  tenantId: string;
  closingCash: number;
}) {
  const shift = await Shift.findById(params.shiftId);
  if (!shift) throw new NotFoundError('Shift', params.shiftId);
  if (shift.tenantId !== params.tenantId) throw new TenantIsolationError();
  if (!shift.isOpen) throw new ConflictError('Shift already closed');

  const expectedCash = shift.openingCash + shift.totalSales;
  const variance = params.closingCash - expectedCash;

  return Shift.findByIdAndUpdate(
    params.shiftId,
    {
      $set: {
        closedAt: new Date(),
        closingCash: params.closingCash,
        expectedCash,
        variance,
        isOpen: false,
      },
    },
    { new: true },
  );
}

export async function getActiveShift(tenantId: string, branchId: string, cashierId: string) {
  return Shift.findOne({ tenantId, branchId, cashierId, isOpen: true });
}

export async function listShifts(params: {
  tenantId: string;
  branchId?: string;
  cashierId?: string;
  isOpen?: boolean;
  page?: number;
  limit?: number;
}) {
  const page = params.page ?? 1;
  const limit = Math.min(params.limit ?? 20, 100);
  const skip = (page - 1) * limit;

  const query: Record<string, unknown> = { tenantId: params.tenantId };
  if (params.branchId) query.branchId = params.branchId;
  if (params.cashierId) query.cashierId = params.cashierId;
  if (params.isOpen !== undefined) query.isOpen = params.isOpen;

  const [data, total] = await Promise.all([
    Shift.find(query).sort({ openedAt: -1 }).skip(skip).limit(limit),
    Shift.countDocuments(query),
  ]);
  return { data, total, page, limit, hasMore: page * limit < total };
}

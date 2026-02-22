import { Tenant } from '../models/Tenant';
import { Branch } from '../models/Branch';
import { Register } from '../models/Register';
import { NotFoundError, ConflictError } from '@pos/shared';

// ── Tenant ───────────────────────────────────
export async function createTenant(params: {
  name: string;
  slug: string;
  plan?: string;
  adminEmail: string;
}) {
  const existing = await Tenant.findOne({ slug: params.slug });
  if (existing) throw new ConflictError(`Tenant slug "${params.slug}" already exists`);

  return Tenant.create({
    name: params.name,
    slug: params.slug,
    plan: params.plan ?? 'starter',
    status: 'trial',
    adminEmail: params.adminEmail,
    settings: { requireShift: false, timezone: 'UTC', currency: 'USD', taxInclusive: false },
    usageCounters: { branchCount: 0, userCount: 0 },
  });
}

export async function getTenant(tenantId: string) {
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw new NotFoundError('Tenant', tenantId);
  return tenant;
}

export async function getTenantBySlug(slug: string) {
  const tenant = await Tenant.findOne({ slug });
  if (!tenant) throw new NotFoundError('Tenant', slug);
  return tenant;
}

export async function listTenants(params: {
  status?: string;
  page?: number;
  limit?: number;
}) {
  const page = params.page ?? 1;
  const limit = Math.min(params.limit ?? 20, 100);
  const skip = (page - 1) * limit;

  const query: Record<string, unknown> = {};
  if (params.status) query.status = params.status;

  const [data, total] = await Promise.all([
    Tenant.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Tenant.countDocuments(query),
  ]);
  return { data, total, page, limit, hasMore: page * limit < total };
}

export async function updateTenantSettings(
  tenantId: string,
  settings: Partial<{
    requireShift: boolean;
    timezone: string;
    currency: string;
    taxInclusive: boolean;
    receiptFooter: string;
  }>,
) {
  const update: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(settings)) {
    update[`settings.${k}`] = v;
  }
  const tenant = await Tenant.findByIdAndUpdate(tenantId, { $set: update }, { new: true });
  if (!tenant) throw new NotFoundError('Tenant', tenantId);
  return tenant;
}

export async function updateTenantStatus(
  tenantId: string,
  status: 'active' | 'suspended' | 'trial',
) {
  const tenant = await Tenant.findByIdAndUpdate(tenantId, { status }, { new: true });
  if (!tenant) throw new NotFoundError('Tenant', tenantId);
  return tenant;
}

// ── Branch ────────────────────────────────────
export async function createBranch(
  tenantId: string,
  params: { name: string; address?: string; phone?: string },
) {
  const branch = await Branch.create({ tenantId, ...params });
  await Tenant.updateOne({ _id: tenantId }, { $inc: { 'usageCounters.branchCount': 1 } });
  return branch;
}

export async function listBranches(tenantId: string) {
  return Branch.find({ tenantId, isActive: true }).sort({ name: 1 });
}

export async function getBranch(branchId: string, tenantId: string) {
  const branch = await Branch.findOne({ _id: branchId, tenantId });
  if (!branch) throw new NotFoundError('Branch', branchId);
  return branch;
}

export async function updateBranch(
  branchId: string,
  tenantId: string,
  updates: Partial<{ name: string; address: string; phone: string; isActive: boolean }>,
) {
  const branch = await Branch.findOneAndUpdate(
    { _id: branchId, tenantId },
    { $set: updates },
    { new: true },
  );
  if (!branch) throw new NotFoundError('Branch', branchId);
  return branch;
}

// ── Register ──────────────────────────────────
export async function createRegister(tenantId: string, branchId: string, name: string) {
  return Register.create({ tenantId, branchId, name });
}

export async function listRegisters(tenantId: string, branchId: string) {
  return Register.find({ tenantId, branchId, isActive: true });
}

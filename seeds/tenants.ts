import mongoose from 'mongoose';

export interface SeededTenant {
  tenantId: string;
  branchId: string;
  registerId: string;
}

export async function seedTenants(db: mongoose.Connection): Promise<SeededTenant> {
  const tenants = db.collection('tenants');
  const branches = db.collection('branches');
  const registers = db.collection('registers');

  const existing = await tenants.findOne({ slug: 'demo-shop' });
  if (existing) {
    console.log('  ↳ Tenant already exists, skipping');
    const branch = await branches.findOne({ tenantId: existing._id.toString() });
    const register = await registers.findOne({ branchId: branch?._id.toString() });
    return {
      tenantId: existing._id.toString(),
      branchId: branch?._id.toString() ?? '',
      registerId: register?._id.toString() ?? '',
    };
  }

  const tenantId = new mongoose.Types.ObjectId();
  await tenants.insertOne({
    _id: tenantId,
    name: 'Demo Shop',
    slug: 'demo-shop',
    plan: 'pro',
    isActive: true,
    settings: {
      currency: 'UZS',
      taxRate: 0.12,
      requireShift: true,
      allowNegativeStock: false,
      receiptFooter: 'Thank you for shopping!',
    },
    usageCounters: { branches: 1, users: 5, ordersThisMonth: 0 },
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const branchId = new mongoose.Types.ObjectId();
  await branches.insertOne({
    _id: branchId,
    tenantId: tenantId.toString(),
    name: 'Main Branch',
    address: '123 Main Street, Tashkent',
    phone: '+998901234567',
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const registerId = new mongoose.Types.ObjectId();
  await registers.insertOne({
    _id: registerId,
    tenantId: tenantId.toString(),
    branchId: branchId.toString(),
    name: 'Register 1',
    isActive: true,
    createdAt: new Date(),
  });

  console.log(`  ↳ Created tenant: Demo Shop (${tenantId})`);
  console.log(`  ↳ Created branch: Main Branch (${branchId})`);
  console.log(`  ↳ Created register: Register 1 (${registerId})`);

  return {
    tenantId: tenantId.toString(),
    branchId: branchId.toString(),
    registerId: registerId.toString(),
  };
}

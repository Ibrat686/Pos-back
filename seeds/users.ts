import mongoose from 'mongoose';
import bcrypt from 'bcrypt';

const SALT_ROUNDS = 12;

async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function seedUsers(
  db: mongoose.Connection,
  tenantId: string,
  branchId: string,
): Promise<void> {
  const users = db.collection('users');

  const seedUsers = [
    {
      email: 'superadmin@pos-platform.com',
      name: 'Super Admin',
      role: 'super_admin',
      password: 'SuperAdmin123!',
      tenantId: 'system',
    },
    {
      email: 'admin@demo-shop.com',
      name: 'Admin User',
      role: 'tenant_admin',
      password: 'admin123!',
    },
    {
      email: 'manager@demo-shop.com',
      name: 'Store Manager',
      role: 'manager',
      password: 'manager123!',
    },
    {
      email: 'cashier1@demo-shop.com',
      name: 'Cashier One',
      role: 'cashier',
      password: 'cashier123!',
    },
    {
      email: 'cashier2@demo-shop.com',
      name: 'Cashier Two',
      role: 'cashier',
      password: 'cashier123!',
    },
    {
      email: 'analyst@demo-shop.com',
      name: 'Business Analyst',
      role: 'analyst',
      password: 'analyst123!',
    },
  ];

  let created = 0;
  for (const u of seedUsers) {
    const userTenantId = (u as { tenantId?: string }).tenantId ?? tenantId;
    const existing = await users.findOne({ email: u.email, tenantId: userTenantId });
    if (existing) continue;

    await users.insertOne({
      _id: new mongoose.Types.ObjectId(),
      tenantId: userTenantId,
      email: u.email,
      name: u.name,
      role: u.role,
      passwordHash: await hashPassword(u.password),
      branchIds: u.role === 'cashier' ? [branchId] : [],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    created++;
    console.log(`  ↳ Created user: ${u.email} (${u.role}) — password: ${u.password}`);
  }

  if (created === 0) {
    console.log('  ↳ Users already exist, skipping');
  }
}

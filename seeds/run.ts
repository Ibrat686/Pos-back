#!/usr/bin/env tsx
/**
 * Seed script — run with: pnpm run seed
 *
 * Seeds:
 *  1. Tenant (Demo Shop) + Branch (Main Branch) + Register → pos_tenants DB
 *  2. Users (admin, manager, cashiers, analyst) → pos_auth DB
 *  3. Products (10 SKUs) + Categories + Stock Balances → pos_inventory DB
 */

import 'dotenv/config';
import mongoose from 'mongoose';

const MONGO_URI = process.env.MONGODB_URI ?? 'mongodb://localhost:27017';

async function run() {
  console.log('\n🌱 POS Platform Seed Script\n');

  // ── Tenant DB ───────────────────────────────
  console.log('→ Connecting to pos_tenants...');
  const tenantConn = await mongoose.createConnection(`${MONGO_URI}/pos_tenants`).asPromise();
  console.log('→ Seeding tenants...');
  const { seedTenants } = await import('./tenants');
  const { tenantId, branchId } = await seedTenants(tenantConn);
  await tenantConn.close();

  // ── Auth DB ─────────────────────────────────
  console.log('\n→ Connecting to pos_auth...');
  const authConn = await mongoose.createConnection(`${MONGO_URI}/pos_auth`).asPromise();
  console.log('→ Seeding users...');
  const { seedUsers } = await import('./users');
  await seedUsers(authConn, tenantId, branchId);
  await authConn.close();

  // ── Inventory DB ────────────────────────────
  console.log('\n→ Connecting to pos_inventory...');
  const inventoryConn = await mongoose.createConnection(`${MONGO_URI}/pos_inventory`).asPromise();
  console.log('→ Seeding products + stock...');
  const { seedProducts } = await import('./products');
  await seedProducts(inventoryConn, tenantId, branchId);
  await inventoryConn.close();

  console.log('\n✅ Seeding complete!\n');
  console.log('Test credentials:');
  console.log('  Super Admin: superadmin@pos-platform.com / SuperAdmin123!');
  console.log('  Admin:       admin@demo-shop.com / admin123!');
  console.log('  Manager:     manager@demo-shop.com / manager123!');
  console.log('  Cashier:     cashier1@demo-shop.com / cashier123!');
  console.log('  Analyst:     analyst@demo-shop.com / analyst123!');
  console.log(`\n  Tenant ID:  ${tenantId}`);
  console.log(`  Branch ID:  ${branchId}`);
  console.log();

  process.exit(0);
}

run().catch(err => {
  console.error('Seed failed:', err);
  process.exit(1);
});

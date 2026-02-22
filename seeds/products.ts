import mongoose from 'mongoose';

interface SeedProduct {
  sku: string;
  name: string;
  categoryName: string;
  price: number;      // in UZS (smallest unit, tiyin)
  costPrice: number;
  taxRate: number;
  unit: string;
  reorderPoint: number;
  reorderQty: number;
  initialStock: number;
}

const SEED_PRODUCTS: SeedProduct[] = [
  { sku: 'BEV-001', name: 'Coca-Cola 0.5L', categoryName: 'Beverages', price: 8000, costPrice: 5000, taxRate: 0.12, unit: 'pcs', reorderPoint: 20, reorderQty: 100, initialStock: 150 },
  { sku: 'BEV-002', name: 'Pepsi 0.5L', categoryName: 'Beverages', price: 8000, costPrice: 5000, taxRate: 0.12, unit: 'pcs', reorderPoint: 20, reorderQty: 100, initialStock: 120 },
  { sku: 'BEV-003', name: 'Water 1L', categoryName: 'Beverages', price: 3000, costPrice: 1500, taxRate: 0.12, unit: 'pcs', reorderPoint: 30, reorderQty: 200, initialStock: 250 },
  { sku: 'SNK-001', name: 'Lays Chips 100g', categoryName: 'Snacks', price: 12000, costPrice: 8000, taxRate: 0.12, unit: 'pcs', reorderPoint: 15, reorderQty: 50, initialStock: 80 },
  { sku: 'SNK-002', name: 'Chocolate Bar', categoryName: 'Snacks', price: 6000, costPrice: 4000, taxRate: 0.12, unit: 'pcs', reorderPoint: 20, reorderQty: 100, initialStock: 100 },
  { sku: 'DAI-001', name: 'Milk 1L', categoryName: 'Dairy', price: 9000, costPrice: 7000, taxRate: 0.12, unit: 'pcs', reorderPoint: 10, reorderQty: 50, initialStock: 60 },
  { sku: 'DAI-002', name: 'Yogurt 200g', categoryName: 'Dairy', price: 7000, costPrice: 5000, taxRate: 0.12, unit: 'pcs', reorderPoint: 10, reorderQty: 50, initialStock: 50 },
  { sku: 'BAK-001', name: 'White Bread', categoryName: 'Bakery', price: 4000, costPrice: 2500, taxRate: 0.12, unit: 'pcs', reorderPoint: 5, reorderQty: 30, initialStock: 40 },
  { sku: 'CIG-001', name: 'Cigarettes L&M', categoryName: 'Tobacco', price: 18000, costPrice: 14000, taxRate: 0.20, unit: 'pcs', reorderPoint: 10, reorderQty: 50, initialStock: 70 },
  { sku: 'HYG-001', name: 'Soap 100g', categoryName: 'Hygiene', price: 5000, costPrice: 3000, taxRate: 0.12, unit: 'pcs', reorderPoint: 10, reorderQty: 40, initialStock: 45 },
];

export async function seedProducts(
  db: mongoose.Connection,
  tenantId: string,
  branchId: string,
): Promise<void> {
  const products = db.collection('products');
  const categories = db.collection('categories');
  const stockBalances = db.collection('stockbalances');
  const stockMovements = db.collection('stockmovements');

  // Create categories
  const categoryMap: Record<string, string> = {};
  for (const catName of [...new Set(SEED_PRODUCTS.map(p => p.categoryName))]) {
    const existing = await categories.findOne({ tenantId, name: catName });
    if (existing) {
      categoryMap[catName] = existing._id.toString();
    } else {
      const catId = new mongoose.Types.ObjectId();
      await categories.insertOne({
        _id: catId,
        tenantId,
        name: catName,
        isActive: true,
        createdAt: new Date(),
      });
      categoryMap[catName] = catId.toString();
    }
  }

  let created = 0;
  for (const p of SEED_PRODUCTS) {
    const existing = await products.findOne({ tenantId, sku: p.sku });
    if (existing) continue;

    const productId = new mongoose.Types.ObjectId();
    await products.insertOne({
      _id: productId,
      tenantId,
      sku: p.sku,
      name: p.name,
      categoryId: categoryMap[p.categoryName],
      price: p.price,
      costPrice: p.costPrice,
      taxRate: p.taxRate,
      unit: p.unit,
      reorderPoint: p.reorderPoint,
      reorderQty: p.reorderQty,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Initial stock balance
    await stockBalances.updateOne(
      { tenantId, branchId, productId: productId.toString() },
      {
        $set: { qty: p.initialStock, updatedAt: new Date() },
        $setOnInsert: { tenantId, branchId, productId: productId.toString(), createdAt: new Date() },
      },
      { upsert: true },
    );

    // Stock movement record
    await stockMovements.insertOne({
      _id: new mongoose.Types.ObjectId(),
      tenantId,
      branchId,
      productId: productId.toString(),
      type: 'purchase',
      qty: p.initialStock,
      note: 'Initial stock (seed)',
      createdAt: new Date(),
    });

    created++;
  }

  if (created === 0) {
    console.log('  ↳ Products already exist, skipping');
  } else {
    console.log(`  ↳ Created ${created} products with initial stock`);
  }
}

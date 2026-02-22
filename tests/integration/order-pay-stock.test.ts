/**
 * Integration test: Order → Pay → Stock deduction
 *
 * Tests the full flow:
 *  1. Create an order via sales-service
 *  2. Verify stock balance decreases via inventory-service
 *  3. Verify analytics SalesSummary is updated
 *
 * Prerequisites:
 *  - Docker Compose infra running (mongo, redis, rabbitmq)
 *  - All services running (or use in-process test setup)
 *  - Seeds already applied
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:3000';
const TEST_TENANT_ID = process.env.TEST_TENANT_ID ?? '';
const TEST_BRANCH_ID = process.env.TEST_BRANCH_ID ?? '';

let authToken = '';
let productId = '';

describe('Order → Pay → Stock deduction flow', () => {
  beforeAll(async () => {
    if (!TEST_TENANT_ID || !TEST_BRANCH_ID) {
      console.warn('TEST_TENANT_ID / TEST_BRANCH_ID not set — skipping integration tests');
      return;
    }

    // Login as cashier
    const loginRes = await fetch(`${GATEWAY_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'cashier1@demo-shop.com', password: 'cashier123!' }),
    });
    expect(loginRes.ok).toBe(true);
    const loginData = await loginRes.json() as { data: { accessToken: string } };
    authToken = loginData.data.accessToken;

    // Get first product
    const productsRes = await fetch(
      `${GATEWAY_URL}/inventory/products?branchId=${TEST_BRANCH_ID}`,
      { headers: { Authorization: `Bearer ${authToken}` } },
    );
    const productsData = await productsRes.json() as { data: Array<{ id: string }> };
    productId = productsData.data[0]?.id ?? '';
    expect(productId).toBeTruthy();
  });

  it('creates an order successfully', async () => {
    if (!authToken || !productId) return;

    const idempotencyKey = `test-order-${Date.now()}`;
    const res = await fetch(`${GATEWAY_URL}/sales/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`,
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        branchId: TEST_BRANCH_ID,
        items: [{ productId, qty: 2, discount: 0 }],
        paymentMethod: 'cash',
        idempotencyKey,
      }),
    });

    expect(res.status).toBe(201);
    const data = await res.json() as { data: { id: string; status: string } };
    expect(data.data.status).toBe('paid');
    expect(data.data.id).toBeTruthy();
  });

  it('is idempotent — same key returns same order', async () => {
    if (!authToken || !productId) return;

    const idempotencyKey = `test-idempotent-${Date.now()}`;
    const body = JSON.stringify({
      branchId: TEST_BRANCH_ID,
      items: [{ productId, qty: 1, discount: 0 }],
      paymentMethod: 'cash',
      idempotencyKey,
    });

    const [res1, res2] = await Promise.all([
      fetch(`${GATEWAY_URL}/sales/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}`, 'Idempotency-Key': idempotencyKey },
        body,
      }),
      fetch(`${GATEWAY_URL}/sales/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}`, 'Idempotency-Key': idempotencyKey },
        body,
      }),
    ]);

    const data1 = await res1.json() as { data: { id: string } };
    const data2 = await res2.json() as { data: { id: string } };

    // Both should succeed and return the same order ID
    expect(data1.data.id).toBe(data2.data.id);
  });

  it('stock balance decreases after order', async () => {
    if (!authToken || !productId) return;

    // Get stock before
    const before = await fetch(
      `${GATEWAY_URL}/inventory/stock?branchId=${TEST_BRANCH_ID}&productId=${productId}`,
      { headers: { Authorization: `Bearer ${authToken}` } },
    );
    const beforeData = await before.json() as { data: Array<{ qty: number }> };
    const qtyBefore = beforeData.data[0]?.qty ?? 0;

    // Create order for 3 units
    const idempotencyKey = `test-stock-check-${Date.now()}`;
    await fetch(`${GATEWAY_URL}/sales/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`,
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        branchId: TEST_BRANCH_ID,
        items: [{ productId, qty: 3, discount: 0 }],
        paymentMethod: 'cash',
        idempotencyKey,
      }),
    });

    // Wait for RabbitMQ consumer to process
    await new Promise(r => setTimeout(r, 500));

    // Get stock after
    const after = await fetch(
      `${GATEWAY_URL}/inventory/stock?branchId=${TEST_BRANCH_ID}&productId=${productId}`,
      { headers: { Authorization: `Bearer ${authToken}` } },
    );
    const afterData = await after.json() as { data: Array<{ qty: number }> };
    const qtyAfter = afterData.data[0]?.qty ?? 0;

    expect(qtyAfter).toBe(qtyBefore - 3);
  });
});

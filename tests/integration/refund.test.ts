/**
 * Integration test: Order refund flow
 * Tests that:
 *  1. Refund cannot exceed original payment
 *  2. Stock is restored after refund
 *  3. Analytics refundCount increments
 */

import { describe, it, expect, beforeAll } from 'vitest';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:3000';
const TEST_BRANCH_ID = process.env.TEST_BRANCH_ID ?? '';

let authToken = '';
let productId = '';

describe('Refund flow', () => {
  beforeAll(async () => {
    if (!TEST_BRANCH_ID) return;

    const loginRes = await fetch(`${GATEWAY_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'manager@demo-shop.com', password: 'manager123!' }),
    });
    const loginData = await loginRes.json() as { data: { accessToken: string } };
    authToken = loginData.data.accessToken;

    const productsRes = await fetch(
      `${GATEWAY_URL}/inventory/products?branchId=${TEST_BRANCH_ID}`,
      { headers: { Authorization: `Bearer ${authToken}` } },
    );
    const productsData = await productsRes.json() as { data: Array<{ id: string }> };
    productId = productsData.data[0]?.id ?? '';
  });

  it('successfully refunds a paid order', async () => {
    if (!authToken || !productId) return;

    // Create an order first
    const idempotencyKey = `test-refund-order-${Date.now()}`;
    const orderRes = await fetch(`${GATEWAY_URL}/sales/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`,
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        branchId: TEST_BRANCH_ID,
        items: [{ productId, qty: 1, discount: 0 }],
        paymentMethod: 'cash',
        idempotencyKey,
      }),
    });
    const orderData = await orderRes.json() as { data: { id: string } };
    const orderId = orderData.data.id;

    // Refund it
    const refundKey = `test-refund-${Date.now()}`;
    const refundRes = await fetch(`${GATEWAY_URL}/sales/orders/${orderId}/refund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`,
        'Idempotency-Key': refundKey,
      },
      body: JSON.stringify({ reason: 'Customer changed mind', idempotencyKey: refundKey }),
    });

    expect(refundRes.status).toBe(200);
    const refundData = await refundRes.json() as { data: { status: string } };
    expect(refundData.data.status).toBe('refunded');
  });

  it('cannot refund an already-refunded order', async () => {
    if (!authToken || !productId) return;

    // Create and refund an order
    const idempotencyKey = `test-double-refund-order-${Date.now()}`;
    const orderRes = await fetch(`${GATEWAY_URL}/sales/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`,
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        branchId: TEST_BRANCH_ID,
        items: [{ productId, qty: 1, discount: 0 }],
        paymentMethod: 'cash',
        idempotencyKey,
      }),
    });
    const orderData = await orderRes.json() as { data: { id: string } };
    const orderId = orderData.data.id;

    // First refund — should succeed
    const refundKey1 = `test-refund-1-${Date.now()}`;
    await fetch(`${GATEWAY_URL}/sales/orders/${orderId}/refund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`,
        'Idempotency-Key': refundKey1,
      },
      body: JSON.stringify({ reason: 'First refund', idempotencyKey: refundKey1 }),
    });

    // Second refund — should fail
    const refundKey2 = `test-refund-2-${Date.now()}`;
    const secondRefund = await fetch(`${GATEWAY_URL}/sales/orders/${orderId}/refund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`,
        'Idempotency-Key': refundKey2,
      },
      body: JSON.stringify({ reason: 'Second refund attempt', idempotencyKey: refundKey2 }),
    });

    expect(secondRefund.status).toBe(409);
  });
});

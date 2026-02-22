/**
 * Sync push idempotency tests
 * Tests that pushing the same sync event twice results in only one order/record
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { v4 as uuidv4 } from 'uuid';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:3000';
const TEST_TENANT_ID = process.env.TEST_TENANT_ID ?? '';
const TEST_BRANCH_ID = process.env.TEST_BRANCH_ID ?? '';

let authToken = '';

describe('Sync push idempotency', () => {
  beforeAll(async () => {
    if (!TEST_TENANT_ID) return;

    const loginRes = await fetch(`${GATEWAY_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'cashier1@demo-shop.com', password: 'cashier123!' }),
    });
    if (loginRes.ok) {
      const data = await loginRes.json() as { data: { accessToken: string } };
      authToken = data.data.accessToken;
    }
  });

  it('pushing the same event twice returns duplicate status for second push', async () => {
    if (!authToken || !TEST_BRANCH_ID) return;

    const eventId = uuidv4();
    const idempotencyKey = `sync-idem-${uuidv4()}`;

    const event = {
      id: eventId,
      type: 'order.create',
      tenantId: TEST_TENANT_ID,
      branchId: TEST_BRANCH_ID,
      deviceId: 'test-device-001',
      payload: {
        items: [],
        paymentMethod: 'cash',
        idempotencyKey,
      },
      clientTs: new Date().toISOString(),
      idempotencyKey,
    };

    // First push
    const res1 = await fetch(`${GATEWAY_URL}/sync/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`,
      },
      body: JSON.stringify({ events: [event] }),
    });
    expect(res1.ok).toBe(true);
    const data1 = await res1.json() as { data: { results: Array<{ id: string; status: string }> } };
    expect(data1.data.results[0].status).toBe('accepted');

    // Second push — same event
    const res2 = await fetch(`${GATEWAY_URL}/sync/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`,
      },
      body: JSON.stringify({ events: [event] }),
    });
    expect(res2.ok).toBe(true);
    const data2 = await res2.json() as { data: { results: Array<{ id: string; status: string }> } };
    expect(data2.data.results[0].status).toBe('duplicate');
  });

  it('pushing a batch with mixed new and duplicate events', async () => {
    if (!authToken || !TEST_BRANCH_ID) return;

    const existingKey = `sync-existing-${uuidv4()}`;
    const existingEvent = {
      id: uuidv4(),
      type: 'order.create',
      tenantId: TEST_TENANT_ID,
      branchId: TEST_BRANCH_ID,
      deviceId: 'test-device-001',
      payload: {},
      clientTs: new Date().toISOString(),
      idempotencyKey: existingKey,
    };

    // Push first time
    await fetch(`${GATEWAY_URL}/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
      body: JSON.stringify({ events: [existingEvent] }),
    });

    // Push again with one duplicate + one new
    const newEvent = {
      id: uuidv4(),
      type: 'order.create',
      tenantId: TEST_TENANT_ID,
      branchId: TEST_BRANCH_ID,
      deviceId: 'test-device-001',
      payload: {},
      clientTs: new Date().toISOString(),
      idempotencyKey: `sync-new-${uuidv4()}`,
    };

    const batchRes = await fetch(`${GATEWAY_URL}/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
      body: JSON.stringify({ events: [existingEvent, newEvent] }),
    });

    const batchData = await batchRes.json() as {
      data: { results: Array<{ id: string; status: string }> };
    };

    const statuses = batchData.data.results.map(r => r.status);
    expect(statuses).toContain('duplicate');
    expect(statuses).toContain('accepted');
  });
});

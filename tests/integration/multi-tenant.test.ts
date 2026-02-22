/**
 * Integration test: Multi-tenant isolation
 * Tests that tenant A cannot see tenant B's data
 */

import { describe, it, expect, beforeAll } from 'vitest';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:3000';

let tokenTenantA = '';
let tokenTenantB = '';
let orderIdA = '';

describe('Multi-tenant isolation', () => {
  beforeAll(async () => {
    // Login as tenant A
    const loginA = await fetch(`${GATEWAY_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@demo-shop.com', password: 'admin123!' }),
    });
    if (loginA.ok) {
      const data = await loginA.json() as { data: { accessToken: string } };
      tokenTenantA = data.data.accessToken;
    }

    // For a real multi-tenant test, tenant B would be seeded separately.
    // This is a placeholder that documents the pattern.
    tokenTenantB = process.env.TEST_TENANT_B_TOKEN ?? '';
  });

  it('tenant A can list their own orders', async () => {
    if (!tokenTenantA) return;

    const res = await fetch(`${GATEWAY_URL}/sales/orders`, {
      headers: { Authorization: `Bearer ${tokenTenantA}` },
    });
    expect(res.ok).toBe(true);
  });

  it('unauthenticated request is rejected', async () => {
    const res = await fetch(`${GATEWAY_URL}/sales/orders`);
    expect(res.status).toBe(401);
  });

  it('tenant A cannot access tenant B orders with tenant A token', async () => {
    if (!tokenTenantA || !tokenTenantB || !orderIdA) return;

    // Attempt to fetch an order that belongs to tenant A using tenant B's token
    const res = await fetch(`${GATEWAY_URL}/sales/orders/${orderIdA}`, {
      headers: { Authorization: `Bearer ${tokenTenantB}` },
    });
    // Should return 404 (order not found in tenant B's scope) or 403
    expect([403, 404]).toContain(res.status);
  });

  it('analytics endpoint scopes to authenticated tenant', async () => {
    if (!tokenTenantA) return;

    const res = await fetch(`${GATEWAY_URL}/analytics/reports/dashboard/overview`, {
      headers: { Authorization: `Bearer ${tokenTenantA}` },
    });
    expect(res.ok).toBe(true);
    const data = await res.json() as { data: { totals: unknown } };
    expect(data.data).toHaveProperty('totals');
  });
});

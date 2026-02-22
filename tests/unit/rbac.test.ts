import { describe, it, expect } from 'vitest';
import { getAllowedTools, hasPermission, ROLE_PERMISSIONS } from '@pos/shared';

describe('RBAC — getAllowedTools', () => {
  it('super_admin gets all tools', () => {
    const tools = getAllowedTools('super_admin');
    expect(tools).toContain('get_sales_summary');
    expect(tools).toContain('create_purchase_order_draft');
    expect(tools).toContain('get_stock_balances');
    expect(tools.length).toBeGreaterThan(5);
  });

  it('cashier gets limited tools', () => {
    const tools = getAllowedTools('cashier');
    // Cashiers can look up products and prices but not full sales data
    expect(tools).not.toContain('create_purchase_order_draft');
    expect(tools).not.toContain('get_cashier_performance');
  });

  it('analyst gets analytics but not write tools', () => {
    const tools = getAllowedTools('analyst');
    expect(tools).toContain('get_sales_summary');
    expect(tools).toContain('get_top_products');
    expect(tools).not.toContain('create_purchase_order_draft');
  });

  it('manager gets more tools than cashier', () => {
    const managerTools = getAllowedTools('manager');
    const cashierTools = getAllowedTools('cashier');
    expect(managerTools.length).toBeGreaterThan(cashierTools.length);
  });

  it('returns empty array for unknown role', () => {
    const tools = getAllowedTools('unknown_role' as never);
    expect(tools).toEqual([]);
  });
});

describe('RBAC — hasPermission', () => {
  it('super_admin has all permissions', () => {
    expect(hasPermission('super_admin', 'orders:create')).toBe(true);
    expect(hasPermission('super_admin', 'tenants:manage')).toBe(true);
    expect(hasPermission('super_admin', 'reports:view')).toBe(true);
  });

  it('cashier can create orders', () => {
    expect(hasPermission('cashier', 'orders:create')).toBe(true);
  });

  it('cashier cannot manage tenants', () => {
    expect(hasPermission('cashier', 'tenants:manage')).toBe(false);
  });

  it('analyst can view reports', () => {
    expect(hasPermission('analyst', 'reports:read')).toBe(true);
  });

  it('analyst cannot create orders', () => {
    expect(hasPermission('analyst', 'orders:create')).toBe(false);
  });

  it('tenant_admin can manage branches', () => {
    expect(hasPermission('tenant_admin', 'branches:manage')).toBe(true);
  });
});

describe('ROLE_PERMISSIONS structure', () => {
  it('all expected roles exist', () => {
    const expectedRoles = ['super_admin', 'tenant_admin', 'manager', 'cashier', 'analyst'];
    for (const role of expectedRoles) {
      expect(ROLE_PERMISSIONS).toHaveProperty(role);
    }
  });

  it('each role has a non-empty permissions array', () => {
    for (const [role, perms] of Object.entries(ROLE_PERMISSIONS)) {
      expect(Array.isArray(perms), `${role} should have an array of permissions`).toBe(true);
      expect(perms.length, `${role} should have at least one permission`).toBeGreaterThan(0);
    }
  });
});

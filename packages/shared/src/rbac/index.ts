import type { UserRole } from '../types';

// ─────────────────────────────────────────────
// RBAC — Role-Based Access Control
// ─────────────────────────────────────────────

export type Permission =
  // Orders
  | 'orders:read'
  | 'orders:create'
  | 'orders:refund'
  // Inventory
  | 'inventory:read'
  | 'inventory:write'
  | 'inventory:adjust'
  // Products
  | 'products:read'
  | 'products:write'
  // Purchase Orders
  | 'purchase_orders:read'
  | 'purchase_orders:create'
  | 'purchase_orders:approve'
  // Reports / Analytics
  | 'reports:read'
  | 'reports:export'
  // Users
  | 'users:read'
  | 'users:write'
  // Billing
  | 'billing:read'
  | 'billing:write'
  // AI
  | 'ai:chat:analytics'
  | 'ai:chat:inventory'
  | 'ai:chat:cashier'
  | 'ai:jobs:create'
  | 'ai:jobs:read'
  // Shifts
  | 'shifts:open'
  | 'shifts:close'
  // Sync
  | 'sync:push'
  | 'sync:pull'
  | 'sync:bootstrap'
  // Tenants
  | 'tenants:manage'
  | 'branches:manage';

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  super_admin: [
    'orders:read', 'orders:create', 'orders:refund',
    'inventory:read', 'inventory:write', 'inventory:adjust',
    'products:read', 'products:write',
    'purchase_orders:read', 'purchase_orders:create', 'purchase_orders:approve',
    'reports:read', 'reports:export',
    'users:read', 'users:write',
    'billing:read', 'billing:write',
    'ai:chat:analytics', 'ai:chat:inventory', 'ai:chat:cashier',
    'ai:jobs:create', 'ai:jobs:read',
    'shifts:open', 'shifts:close',
    'sync:push', 'sync:pull', 'sync:bootstrap',
    'tenants:manage', 'branches:manage',
  ],
  tenant_admin: [
    'orders:read', 'orders:create', 'orders:refund',
    'inventory:read', 'inventory:write', 'inventory:adjust',
    'products:read', 'products:write',
    'purchase_orders:read', 'purchase_orders:create', 'purchase_orders:approve',
    'reports:read', 'reports:export',
    'users:read', 'users:write',
    'billing:read',
    'ai:chat:analytics', 'ai:chat:inventory', 'ai:chat:cashier',
    'ai:jobs:create', 'ai:jobs:read',
    'shifts:open', 'shifts:close',
    'sync:push', 'sync:pull', 'sync:bootstrap',
    'branches:manage',
  ],
  manager: [
    'orders:read', 'orders:create', 'orders:refund',
    'inventory:read', 'inventory:write', 'inventory:adjust',
    'products:read', 'products:write',
    'purchase_orders:read', 'purchase_orders:create',
    'reports:read', 'reports:export',
    'users:read',
    'ai:chat:analytics', 'ai:chat:inventory',
    'ai:jobs:create', 'ai:jobs:read',
    'shifts:open', 'shifts:close',
    'sync:push', 'sync:pull', 'sync:bootstrap',
  ],
  cashier: [
    'orders:read', 'orders:create',
    'inventory:read',
    'products:read',
    'reports:read',
    'ai:chat:cashier',
    'shifts:open', 'shifts:close',
    'sync:push', 'sync:pull',
  ],
  analyst: [
    'orders:read',
    'inventory:read',
    'products:read',
    'reports:read', 'reports:export',
    'ai:chat:analytics',
    'ai:jobs:create', 'ai:jobs:read',
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function getPermissions(role: UserRole): Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}

/** Allowed AI tools per role */
export const AI_TOOL_PERMISSIONS: Record<UserRole, string[]> = {
  super_admin: [
    'get_sales_summary', 'get_sales_timeseries', 'get_branch_comparison',
    'get_top_products', 'get_cashier_performance', 'get_margin_summary',
    'get_stock_balances', 'get_sales_velocity', 'get_supplier_lead_times',
    'get_inbound_purchase_orders', 'create_purchase_order_draft',
    'approve_purchase_order',
    'generate_report_pdf', 'send_telegram_summary', 'create_promo_draft',
  ],
  tenant_admin: [
    'get_sales_summary', 'get_sales_timeseries', 'get_branch_comparison',
    'get_top_products', 'get_cashier_performance', 'get_margin_summary',
    'get_stock_balances', 'get_sales_velocity', 'get_supplier_lead_times',
    'get_inbound_purchase_orders', 'create_purchase_order_draft',
    'approve_purchase_order',
    'generate_report_pdf', 'send_telegram_summary', 'create_promo_draft',
  ],
  manager: [
    'get_sales_summary', 'get_sales_timeseries', 'get_branch_comparison',
    'get_top_products', 'get_margin_summary',
    'get_stock_balances', 'get_sales_velocity', 'get_supplier_lead_times',
    'get_inbound_purchase_orders', 'create_purchase_order_draft',
    'generate_report_pdf',
  ],
  analyst: [
    'get_sales_summary', 'get_sales_timeseries', 'get_branch_comparison',
    'get_top_products', 'get_cashier_performance', 'get_margin_summary',
    'get_stock_balances', 'get_sales_velocity',
    'generate_report_pdf',
  ],
  cashier: [],
};

export function getAllowedTools(role: UserRole): string[] {
  return AI_TOOL_PERMISSIONS[role] ?? [];
}

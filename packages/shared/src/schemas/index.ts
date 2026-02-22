import { z } from 'zod';

// ─────────────────────────────────────────────
// Common Zod Schemas
// ─────────────────────────────────────────────

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid MongoDB ObjectId');
/** Alias kept for backward compat */
export const idSchema = objectIdSchema;

export const uuidSchema = z.string().uuid('Invalid UUID');

export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export const dateRangeSchema = z
  .object({
    from: z.string().datetime(),
    to: z.string().datetime(),
  })
  .refine(d => new Date(d.from) <= new Date(d.to), {
    message: '"from" must be before "to"',
  });

// ── Order Schemas ────────────────────────────
export const orderItemSchema = z.object({
  productId: objectIdSchema,
  qty: z.number().positive(),
  discount: z.number().min(0).default(0),
});

export const paymentSplitSchema = z.object({
  method: z.enum(['cash', 'card', 'transfer']),
  amount: z.number().positive(),
});

export const createOrderSchema = z.object({
  branchId: objectIdSchema,
  shiftId: objectIdSchema.optional(),
  registerId: objectIdSchema.optional(),
  items: z.array(orderItemSchema).min(1),
  paymentMethod: z.enum(['cash', 'card', 'transfer', 'mixed']),
  paymentSplits: z.array(paymentSplitSchema).optional(),
  note: z.string().max(500).optional(),
  idempotencyKey: z.string().min(1).max(128),
});

export const refundOrderSchema = z.object({
  reason: z.string().max(500).optional(),
  idempotencyKey: z.string().min(1).max(128),
});

// ── Inventory Schemas ────────────────────────
export const createProductSchema = z.object({
  sku: z.string().min(1).max(64),
  barcode: z.string().max(64).optional(),
  name: z.string().min(1).max(200),
  categoryId: objectIdSchema.optional(),
  price: z.number().int().nonnegative(),
  costPrice: z.number().int().nonnegative(),
  taxRate: z.number().min(0).max(1),
  unit: z.enum(['pcs', 'kg', 'g', 'L', 'mL', 'box', 'pack']),
  reorderPoint: z.number().int().nonnegative().optional(),
  reorderQty: z.number().int().positive().optional(),
  supplierId: objectIdSchema.optional(),
  imageUrl: z.string().url().optional(),
});

export const stockAdjustmentSchema = z.object({
  branchId: objectIdSchema,
  productId: objectIdSchema,
  qty: z.number().int(),
  type: z.enum(['adjustment', 'purchase', 'write_off', 'transfer_in', 'transfer_out']),
  note: z.string().max(500).optional(),
});

// ── Shift Schemas ─────────────────────────────
export const openShiftSchema = z.object({
  branchId: objectIdSchema,
  registerId: objectIdSchema.optional(),
  openingCash: z.number().int().nonnegative(),
});

export const closeShiftSchema = z.object({
  closingCash: z.number().int().nonnegative(),
});

// ── Tenant / Branch Schemas ──────────────────
export const createTenantSchema = z.object({
  name: z.string().min(2).max(100),
  slug: z.string().regex(/^[a-z0-9-]+$/, 'slug must be lowercase alphanumeric with hyphens'),
  plan: z.enum(['starter', 'pro', 'enterprise']).default('starter'),
  adminEmail: z.string().email(),
  adminName: z.string().min(1).max(100),
  adminPassword: z.string().min(8),
});

export const createBranchSchema = z.object({
  name: z.string().min(1).max(100),
  address: z.string().max(300).optional(),
  phone: z.string().max(20).optional(),
});

// ── Auth Schemas ─────────────────────────────
export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  deviceId: z.string().min(1).max(128).optional(),
  deviceName: z.string().max(100).optional(),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1),
});

export const registerUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1).max(100),
  role: z.enum(['manager', 'cashier', 'analyst']),
  branchIds: z.array(objectIdSchema).default([]),
});

// ── AI Schemas ────────────────────────────────
export const aiChatBodySchema = z.object({
  sessionId: objectIdSchema.optional(),
  message: z.string().min(1).max(4000),
  mode: z.enum(['analytics', 'inventory', 'cashier', 'admin']),
  contextScopes: z
    .array(z.enum(['sales', 'inventory', 'products', 'customers', 'promotions']))
    .default([]),
});

export const aiJobBodySchema = z.object({
  type: z.enum(['report.generate', 'forecast.sales', 'reorder.suggest']),
  params: z.record(z.unknown()),
  idempotencyKey: z.string().min(1).max(128),
});

export const aiBudgetBodySchema = z.object({
  monthlyCapUsd: z.number().positive(),
});

// ── Sync Schemas ──────────────────────────────
export const syncEventSchema = z.object({
  id: uuidSchema,
  type: z.enum([
    'order.create',
    'order.pay',
    'order.cancel',
    'shift.open',
    'shift.close',
    'stock.adjustment',
  ]),
  tenantId: objectIdSchema,
  branchId: objectIdSchema,
  deviceId: z.string().min(1),
  payload: z.record(z.unknown()),
  clientTs: z.string().datetime(),
  idempotencyKey: z.string().min(1).max(128),
});

export const syncPushSchema = z.object({
  events: z.array(syncEventSchema).min(1).max(100),
});

export const syncPullSchema = z.object({
  branchId: objectIdSchema,
  deviceId: z.string().min(1),
  lastSeq: z.coerce.number().int().nonnegative().default(0),
});

// ── AI Tool Param Schemas (strict whitelist) ──
export const getSalesSummarySchema = z.object({
  branchId: z.union([objectIdSchema, z.literal('all')]).optional(),
  from: z.string().datetime(),
  to: z.string().datetime(),
});

export const getSalesTimeseriesSchema = z.object({
  branchId: z.union([objectIdSchema, z.literal('all')]).optional(),
  from: z.string().datetime(),
  to: z.string().datetime(),
  granularity: z.enum(['day', 'week', 'month']).default('day'),
});

export const getTopProductsSchema = z.object({
  branchId: z.union([objectIdSchema, z.literal('all')]).optional(),
  from: z.string().datetime(),
  to: z.string().datetime(),
  limit: z.number().int().positive().max(50).default(10),
  orderBy: z.enum(['revenue', 'qty']).default('revenue'),
});

export const getStockBalancesSchema = z.object({
  branchId: z.union([objectIdSchema, z.literal('all')]).optional(),
  lowStockOnly: z.boolean().default(false),
  productIds: z.array(objectIdSchema).optional(),
});

export const createPurchaseOrderDraftSchema = z.object({
  branchId: objectIdSchema,
  supplierId: objectIdSchema.optional(),
  items: z
    .array(
      z.object({
        productId: objectIdSchema,
        qty: z.number().positive(),
        unitCost: z.number().positive().optional(),
      }),
    )
    .min(1),
  note: z.string().max(500).optional(),
});

// Tool name → Zod schema map (whitelist)
export const TOOL_SCHEMAS: Record<string, z.ZodTypeAny> = {
  get_sales_summary: getSalesSummarySchema,
  get_sales_timeseries: getSalesTimeseriesSchema,
  get_branch_comparison: z.object({
    from: z.string().datetime(),
    to: z.string().datetime(),
  }),
  get_top_products: getTopProductsSchema,
  get_cashier_performance: z.object({
    from: z.string().datetime(),
    to: z.string().datetime(),
    branchId: z.union([objectIdSchema, z.literal('all')]).optional(),
  }),
  get_margin_summary: z.object({
    from: z.string().datetime(),
    to: z.string().datetime(),
  }),
  get_stock_balances: getStockBalancesSchema,
  get_sales_velocity: z.object({
    productIds: z.array(objectIdSchema).optional(),
    days: z.number().int().positive().max(365).default(30),
  }),
  get_supplier_lead_times: z.object({
    supplierIds: z.array(objectIdSchema).optional(),
  }),
  get_inbound_purchase_orders: z.object({
    status: z.enum(['pending_approval', 'approved', 'ordered']).optional(),
  }),
  create_purchase_order_draft: createPurchaseOrderDraftSchema,
  approve_purchase_order: z.object({ purchaseOrderId: objectIdSchema }),
  generate_report_pdf: z.object({
    type: z.enum(['sales', 'inventory', 'margin']),
    from: z.string().datetime(),
    to: z.string().datetime(),
  }),
  send_telegram_summary: z.object({
    chatId: z.string().optional(),
    summaryType: z.enum(['daily', 'weekly']),
  }),
  create_promo_draft: z.object({
    name: z.string(),
    discount: z.number().min(0).max(100),
    productIds: z.array(objectIdSchema).optional(),
    validFrom: z.string().datetime(),
    validTo: z.string().datetime(),
  }),
};

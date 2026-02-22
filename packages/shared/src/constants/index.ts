// ─────────────────────────────────────────────
// Platform Constants
// ─────────────────────────────────────────────

// ── RabbitMQ Exchanges ───────────────────────
export const EXCHANGES = {
  SALES: 'pos.sales',
  INVENTORY: 'pos.inventory',
  BILLING: 'pos.billing',
  SYNC: 'pos.sync',
} as const;

// ── RabbitMQ Routing Keys ────────────────────
export const ROUTING_KEYS = {
  ORDER_PAID: 'order.paid',
  ORDER_REFUNDED: 'order.refunded',
  ORDER_CANCELLED: 'order.cancelled',
  STOCK_UPDATED: 'stock.updated',
  STOCK_LOW: 'stock.low',
  PURCHASE_ORDER_CREATED: 'purchase_order.created',
  PURCHASE_ORDER_APPROVED: 'purchase_order.approved',
  SYNC_PUSH: 'sync.push',
  SYNC_CONFLICT: 'sync.conflict',
} as const;

// ── BullMQ Queue Names ───────────────────────
export const QUEUES = {
  REORDER_JOBS: 'reorder-jobs',
  SYNC_REPLAY: 'sync-replay-jobs',
  REPORT_JOBS: 'report-jobs',
  OUTBOX_PUBLISHER: 'outbox-publisher',
  AI_JOBS: 'ai-jobs',
} as const;

// ── Database Names ────────────────────────────
export const DB_NAMES = {
  AUTH: 'pos_auth',
  TENANTS: 'pos_tenants',
  SALES: 'pos_sales',
  INVENTORY: 'pos_inventory',
  ANALYTICS: 'pos_analytics',
  BILLING: 'pos_billing',
  AI: 'pos_ai',
  SYNC: 'pos_sync',
} as const;

// ── Pagination Defaults ──────────────────────
export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
} as const;

// ── AI Defaults ──────────────────────────────
export const AI_DEFAULTS = {
  MODEL: 'claude-sonnet-4-6',
  MAX_TOKENS: 8192,
  MAX_SESSION_MESSAGES: 20,
  MONTHLY_CAP_USD: 50,
} as const;

// ── HTTP Headers ─────────────────────────────
export const HEADERS = {
  IDEMPOTENCY_KEY: 'idempotency-key',
  INTERNAL_API_KEY: 'x-internal-api-key',
  TENANT_ID: 'x-tenant-id',
  REQUEST_ID: 'x-request-id',
} as const;

// ── Token Costs (USD per 1M tokens) ──────────
export const TOKEN_COSTS = {
  'claude-sonnet-4-6': { input: 3.0, output: 15.0 },
  'claude-haiku-4-5-20251001': { input: 0.25, output: 1.25 },
  'claude-opus-4-6': { input: 15.0, output: 75.0 },
} as const;

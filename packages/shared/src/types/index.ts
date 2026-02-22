// ─────────────────────────────────────────────
// Core Domain Types — POS Platform
// ─────────────────────────────────────────────

export type ID = string; // MongoDB ObjectId as string

// ── Tenant ──────────────────────────────────
export type SubscriptionPlan = 'starter' | 'pro' | 'enterprise';

export interface Tenant {
  id: ID;
  name: string;
  slug: string;
  plan: SubscriptionPlan;
  status: 'active' | 'suspended' | 'trial';
  settings?: TenantSettings;
  createdAt: Date;
}

export interface TenantSettings {
  requireShift: boolean;
  timezone: string;
  currency: string;
  taxInclusive: boolean;
  receiptFooter?: string;
}

// ── Branch ──────────────────────────────────
export interface Branch {
  id: ID;
  tenantId: ID;
  name: string;
  address?: string;
  phone?: string;
  isActive: boolean;
  createdAt: Date;
}

// ── Register ────────────────────────────────
export interface Register {
  id: ID;
  tenantId: ID;
  branchId: ID;
  name: string;
  isActive: boolean;
  createdAt: Date;
}

// ── User / RBAC ──────────────────────────────
export type UserRole =
  | 'super_admin'   // platform admin (cross-tenant)
  | 'tenant_admin'  // tenant owner
  | 'manager'       // branch manager
  | 'cashier'       // POS operator
  | 'analyst';      // read-only analytics

export interface User {
  id: ID;
  tenantId: ID;
  email: string;
  name: string;
  role: UserRole;
  branchIds: ID[];
  isActive: boolean;
  createdAt: Date;
}

export interface AuthPayload {
  sub: ID;         // userId
  tenantId: ID;
  role: UserRole;
  branchIds: ID[];
  iat: number;
  exp: number;
}

export interface DeviceSession {
  id: ID;
  userId: ID;
  tenantId: ID;
  deviceId: string;
  deviceName?: string;
  refreshToken: string;
  expiresAt: Date;
  createdAt: Date;
}

// ── Product / Catalog ────────────────────────
export interface Category {
  id: ID;
  tenantId: ID;
  name: string;
  parentId?: ID;
  sortOrder: number;
  isActive: boolean;
}

export interface Product {
  id: ID;
  tenantId: ID;
  sku: string;
  barcode?: string;
  name: string;
  categoryId?: ID;
  price: number;       // in smallest unit (e.g. tiyin / cents)
  costPrice: number;
  taxRate: number;     // 0–1 (e.g., 0.12)
  unit: string;        // 'pcs', 'kg', 'L'
  reorderPoint?: number;
  reorderQty?: number;
  supplierId?: ID;
  imageUrl?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// ── Order / Sales ────────────────────────────
export type OrderStatus = 'draft' | 'pending' | 'paid' | 'refunded' | 'cancelled';
export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'mixed';

export interface OrderItem {
  productId: ID;
  sku: string;
  name: string;
  qty: number;
  unitPrice: number;
  discount: number;    // absolute amount off per item
  taxRate: number;
  lineTotal: number;   // (unitPrice - discount) * qty
}

export interface PaymentSplit {
  method: Exclude<PaymentMethod, 'mixed'>;
  amount: number;
}

export interface Order {
  id: ID;
  tenantId: ID;
  branchId: ID;
  registerId?: ID;
  shiftId?: ID;
  cashierId: ID;
  status: OrderStatus;
  items: OrderItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  paymentMethod: PaymentMethod;
  paymentSplits?: PaymentSplit[];
  paidAt?: Date;
  refundedOrderId?: ID;    // if this is a refund, points to original
  originalOrderId?: ID;   // on original order, points to refund
  idempotencyKey: string;
  receiptNumber?: string;
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ── Inventory ────────────────────────────────
export type MovementType =
  | 'sale'
  | 'return'
  | 'purchase'
  | 'adjustment'
  | 'transfer_in'
  | 'transfer_out'
  | 'write_off';

export interface StockMovement {
  id: ID;
  tenantId: ID;
  branchId: ID;
  productId: ID;
  type: MovementType;
  qty: number;          // positive = in, negative = out
  referenceId?: ID;     // orderId, purchaseOrderId, etc.
  referenceType?: string;
  note?: string;
  createdAt: Date;
  createdBy: ID;
}

export interface StockBalance {
  tenantId: ID;
  branchId: ID;
  productId: ID;
  qty: number;
  reservedQty: number;  // held for pending orders
  updatedAt: Date;
}

// ── Purchase Orders ──────────────────────────
export type PurchaseOrderStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'ordered'
  | 'received'
  | 'cancelled';

export interface PurchaseOrderItem {
  productId: ID;
  sku: string;
  name: string;
  qty: number;
  unitCost: number;
}

export interface PurchaseOrder {
  id: ID;
  tenantId: ID;
  branchId: ID;
  supplierId?: ID;
  status: PurchaseOrderStatus;
  items: PurchaseOrderItem[];
  totalCost: number;
  isDraft: boolean;
  generatedByAI: boolean;
  approvedBy?: ID;
  approvedAt?: Date;
  note?: string;
  createdAt: Date;
  createdBy: ID;
}

// ── Shift ────────────────────────────────────
export interface Shift {
  id: ID;
  tenantId: ID;
  branchId: ID;
  registerId?: ID;
  cashierId: ID;
  openedAt: Date;
  closedAt?: Date;
  openingCash: number;
  closingCash?: number;
  expectedCash?: number;
  variance?: number;
  isOpen: boolean;
  orderCount: number;
  totalSales: number;
}

// ── Domain Events (for outbox + RabbitMQ) ─────
export type DomainEventType =
  // Sales
  | 'order.paid'
  | 'order.refunded'
  | 'order.cancelled'
  // Inventory
  | 'stock.updated'
  | 'stock.low'
  | 'purchase_order.created'
  | 'purchase_order.approved'
  // Sync
  | 'sync.push'
  | 'sync.conflict';

export interface DomainEvent<T = unknown> {
  id: string;
  type: DomainEventType;
  tenantId: ID;
  aggregateId: ID;
  aggregateType: string;
  payload: T;
  occurredAt: Date;
  version: number;
}

// ── Offline / Sync ────────────────────────────
export type SyncEventType =
  | 'order.create'
  | 'order.pay'
  | 'order.cancel'
  | 'shift.open'
  | 'shift.close'
  | 'stock.adjustment';

export interface SyncEvent {
  id: string;              // client-generated UUID
  type: SyncEventType;
  tenantId: ID;
  branchId: ID;
  deviceId: string;
  payload: unknown;
  clientTs: Date;          // client timestamp
  serverTs?: Date;         // set on server receipt
  idempotencyKey: string;  // same as id for most cases
}

export interface SyncToken {
  deviceId: string;
  tenantId: ID;
  branchId: ID;
  lastSeq: number;
  lastSyncAt: Date;
}

// ── AI ───────────────────────────────────────
export type AIMode = 'analytics' | 'inventory' | 'cashier' | 'admin';

export interface AIMessage {
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: AIToolCall[];
  createdAt: Date;
}

export interface AIToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
  output?: unknown;
}

export interface AISession {
  id: ID;
  tenantId: ID;
  userId: ID;
  mode: AIMode;
  messages: AIMessage[];
  createdAt: Date;
  updatedAt: Date;
}

export interface AIUsageLedger {
  id: ID;
  tenantId: ID;
  userId: ID;
  sessionId?: ID;
  jobId?: ID;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  createdAt: Date;
}

export interface AIBudget {
  tenantId: ID;
  monthlyCapUsd: number;
  currentMonthUsd: number;
  month: string; // 'YYYY-MM'
}

export type AIJobType =
  | 'report.generate'
  | 'forecast.sales'
  | 'reorder.suggest';

export type AIJobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface AIJob {
  id: ID;
  tenantId: ID;
  userId: ID;
  type: AIJobType;
  params: Record<string, unknown>;
  status: AIJobStatus;
  result?: unknown;
  errorMessage?: string;
  idempotencyKey: string;
  bullJobId?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ── Analytics Aggregates ─────────────────────
export interface SalesSummary {
  tenantId: ID;
  branchId?: ID;
  date: string;           // YYYY-MM-DD
  orderCount: number;
  revenue: number;
  taxTotal: number;
  discountTotal: number;
  avgOrderValue: number;
  refundCount: number;
  refundAmount: number;
}

// ── Billing ──────────────────────────────────
export interface BillingPlan {
  id: ID;
  name: SubscriptionPlan;
  priceUsd: number;
  maxBranches: number;
  maxUsers: number;
  aiTokensPerMonth: number;
  features: string[];
}

export interface Subscription {
  id: ID;
  tenantId: ID;
  planId: ID;
  status: 'active' | 'cancelled' | 'past_due' | 'trialing';
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  stripeSubscriptionId?: string;
  createdAt: Date;
}

// ── Pagination ───────────────────────────────
export interface PaginationQuery {
  page?: number;
  limit?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

// ── API Response ─────────────────────────────
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
  meta?: Record<string, unknown>;
}

// ── Fastify Request Augmentation ─────────────
// Used as the type for request.user in Fastify routes
export interface RequestUser {
  sub: ID;
  tenantId: ID;
  role: UserRole;
  branchIds: ID[];
}

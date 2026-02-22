import { redactObjectPII } from '@pos/shared';
import { createLogger } from '@pos/observability';
const logger = createLogger({ service: 'app' });

// ─────────────────────────────────────────────
// Context Fetcher
// Fetches tenant-safe aggregated data from core services.
// NEVER exposes raw PII or transaction details.
// ─────────────────────────────────────────────

const INTERNAL_SECRET = process.env.INTERNAL_API_SECRET ?? '';

export class ContextFetcher {
  async fetch(tenantId: string, type: string): Promise<unknown> {
    switch (type) {
      case 'sales_snapshot':    return this.salesSnapshot(tenantId);
      case 'inventory_snapshot': return this.inventorySnapshot(tenantId);
      case 'product_summary':   return this.productSummary(tenantId);
      default:
        return null;
    }
  }

  private async salesSnapshot(tenantId: string): Promise<unknown> {
    // Fetch from analytics-service — aggregates only
    const today = new Date();
    const from = new Date(today.getFullYear(), today.getMonth(), 1).toISOString();
    const to = today.toISOString();

    try {
      const resp = await this.internal(
        `http://localhost:${process.env.PORT_ANALYTICS ?? 3006}/internal/tools`,
        tenantId,
        { toolName: 'get_sales_summary', params: { from, to } },
      );
      return redactObjectPII(resp);
    } catch (err) {
      logger.warn('context.sales_snapshot.failed', { tenantId, err });
      return null;
    }
  }

  private async inventorySnapshot(tenantId: string): Promise<unknown> {
    try {
      const resp = await this.internal(
        `http://localhost:${process.env.PORT_INVENTORY ?? 3004}/internal/tools`,
        tenantId,
        { toolName: 'get_stock_balances', params: { lowStockOnly: false } },
      );
      return redactObjectPII(resp);
    } catch (err) {
      logger.warn('context.inventory_snapshot.failed', { tenantId, err });
      return null;
    }
  }

  private async productSummary(tenantId: string): Promise<unknown> {
    try {
      const resp = await this.internal(
        `http://localhost:${process.env.PORT_ANALYTICS ?? 3006}/internal/tools`,
        tenantId,
        { toolName: 'get_top_products', params: { from: this.monthStart(), to: new Date().toISOString(), limit: 20 } },
      );
      return redactObjectPII(resp);
    } catch (err) {
      logger.warn('context.product_summary.failed', { tenantId, err });
      return null;
    }
  }

  private async internal(url: string, tenantId: string, body: unknown): Promise<unknown> {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': INTERNAL_SECRET,
        'x-tenant-id': tenantId,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5_000),
    });
    if (!resp.ok) throw new Error(`Internal call failed: ${resp.status}`);
    const json = await resp.json() as { data: unknown };
    return json.data;
  }

  private monthStart(): string {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
  }
}

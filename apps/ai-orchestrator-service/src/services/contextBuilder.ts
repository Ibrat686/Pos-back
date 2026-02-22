import { redactObjectPII } from '@pos/shared';
import { createLogger } from '@pos/observability';

// ─────────────────────────────────────────────
// Context Builder
// Builds a minimal, PII-free context pack for Claude.
// Only aggregates — never raw transaction data.
// ─────────────────────────────────────────────

const log = createLogger({ service: 'ai-orchestrator:context' });

const MAX_CONTEXT_LENGTH = 8000; // characters

const CONTEXT_URLS: Record<string, string> = {
  sales_snapshot:     `http://localhost:${process.env.PORT_ANALYTICS ?? 3006}/reports/internal/context/sales_snapshot`,
  inventory_snapshot: `http://localhost:${process.env.PORT_INVENTORY ?? 3004}/internal/context/inventory_snapshot`,
  product_summary:    `http://localhost:${process.env.PORT_INVENTORY ?? 3004}/internal/context/product_summary`,
};

export class ContextBuilder {
  async build(tenantId: string, userId: string, scopes: string[]): Promise<string> {
    const parts: string[] = [];

    try {
      if (scopes.includes('sales')) {
        const sales = await this.fetchAggregate(tenantId, 'sales_snapshot');
        if (sales) parts.push(`<sales_snapshot>\n${JSON.stringify(redactObjectPII(sales), null, 2)}\n</sales_snapshot>`);
      }

      if (scopes.includes('inventory')) {
        const inventory = await this.fetchAggregate(tenantId, 'inventory_snapshot');
        if (inventory) parts.push(`<inventory_snapshot>\n${JSON.stringify(redactObjectPII(inventory), null, 2)}\n</inventory_snapshot>`);
      }

      if (scopes.includes('products')) {
        const products = await this.fetchAggregate(tenantId, 'product_summary');
        if (products) parts.push(`<product_summary>\n${JSON.stringify(redactObjectPII(products), null, 2)}\n</product_summary>`);
      }
    } catch (err) {
      log.warn({ tenantId, userId, err }, 'context.build.error');
    }

    const ctx = parts.join('\n\n');
    // Truncate if too large
    return ctx.length > MAX_CONTEXT_LENGTH
      ? ctx.slice(0, MAX_CONTEXT_LENGTH) + '\n...[context truncated]'
      : ctx;
  }

  private async fetchAggregate(tenantId: string, type: string): Promise<unknown> {
    const url = CONTEXT_URLS[type];
    if (!url) return null;

    const resp = await fetch(url, {
      headers: {
        'x-internal-api-key': process.env.INTERNAL_API_KEY ?? '',
        'x-tenant-id': tenantId,
      },
      signal: AbortSignal.timeout(5_000),
    });
    if (!resp.ok) return null;
    const json = await resp.json() as { data: unknown };
    return json.data;
  }
}

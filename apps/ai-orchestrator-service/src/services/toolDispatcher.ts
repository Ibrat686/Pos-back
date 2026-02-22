import { createLogger } from '@pos/observability';
import { ToolNotAllowedError, TOOL_SCHEMAS } from '@pos/shared';

// ─────────────────────────────────────────────
// Tool Dispatcher
// Strictly whitelisted. Calls internal services.
// ─────────────────────────────────────────────

const log = createLogger({ service: 'ai-orchestrator:tool-dispatcher' });

const INTERNAL_SECRET = process.env.INTERNAL_API_SECRET ?? '';

const SERVICE_URLS: Record<string, string> = {
  get_sales_summary:           `http://localhost:${process.env.PORT_ANALYTICS ?? 3006}/internal/tools`,
  get_sales_timeseries:        `http://localhost:${process.env.PORT_ANALYTICS ?? 3006}/internal/tools`,
  get_branch_comparison:       `http://localhost:${process.env.PORT_ANALYTICS ?? 3006}/internal/tools`,
  get_top_products:            `http://localhost:${process.env.PORT_ANALYTICS ?? 3006}/internal/tools`,
  get_cashier_performance:     `http://localhost:${process.env.PORT_ANALYTICS ?? 3006}/internal/tools`,
  get_margin_summary:          `http://localhost:${process.env.PORT_ANALYTICS ?? 3006}/internal/tools`,
  get_stock_balances:          `http://localhost:${process.env.PORT_INVENTORY ?? 3004}/internal/tools`,
  get_sales_velocity:          `http://localhost:${process.env.PORT_INVENTORY ?? 3004}/internal/tools`,
  get_supplier_lead_times:     `http://localhost:${process.env.PORT_INVENTORY ?? 3004}/internal/tools`,
  get_inbound_purchase_orders: `http://localhost:${process.env.PORT_INVENTORY ?? 3004}/internal/tools`,
  create_purchase_order_draft: `http://localhost:${process.env.PORT_INVENTORY ?? 3004}/internal/tools`,
  approve_purchase_order:      `http://localhost:${process.env.PORT_INVENTORY ?? 3004}/internal/tools`,
  generate_report_pdf:         `http://localhost:${process.env.PORT_ANALYTICS ?? 3006}/internal/tools`,
  send_telegram_summary:       `http://localhost:${process.env.PORT_NOTIFICATION ?? 3007}/internal/tools`,
  create_promo_draft:          `http://localhost:${process.env.PORT_SALES ?? 3003}/internal/tools`,
};

export class ToolDispatcher {
  async dispatch(toolName: string, params: unknown, tenantId: string): Promise<unknown> {
    // 1. Whitelist check
    if (!(toolName in SERVICE_URLS)) {
      throw new ToolNotAllowedError(toolName);
    }

    // 2. Schema validation
    const schema = TOOL_SCHEMAS[toolName];
    const validated = schema ? schema.parse(params) : params;

    // 3. Call internal service
    const url = SERVICE_URLS[toolName];
    log.info({ toolName, tenantId }, 'tool.dispatch');

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-api-key': INTERNAL_SECRET,
        'x-tenant-id': tenantId,
        'x-tool-name': toolName,
      },
      body: JSON.stringify({ toolName, params: validated }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      const text = await response.text();
      log.error({ toolName, status: response.status, text }, 'tool.dispatch.error');
      throw new Error(`Tool ${toolName} failed: ${response.status}`);
    }

    const result = await response.json() as { data: unknown };
    return result.data;
  }
}

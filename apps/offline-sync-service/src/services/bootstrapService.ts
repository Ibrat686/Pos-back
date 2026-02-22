import { createLogger } from '@pos/observability';

const log = createLogger({ service: 'offline-sync:bootstrap' });

const INTERNAL_KEY = process.env.INTERNAL_API_KEY ?? '';

async function fetchFromService(url: string, tenantId: string): Promise<unknown> {
  try {
    const resp = await fetch(url, {
      headers: { 'x-internal-api-key': INTERNAL_KEY, 'x-tenant-id': tenantId },
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) return null;
    const json = await resp.json() as { data: unknown };
    return json.data;
  } catch {
    return null;
  }
}

export async function buildBootstrap(tenantId: string, branchId: string): Promise<Record<string, unknown>> {
  const PORT_INVENTORY = process.env.PORT_INVENTORY ?? '3004';

  log.info({ tenantId, branchId }, 'Building bootstrap snapshot');

  const [products, stockBalances] = await Promise.all([
    fetchFromService(`http://localhost:${PORT_INVENTORY}/products?branchId=${branchId}`, tenantId),
    fetchFromService(`http://localhost:${PORT_INVENTORY}/stock?branchId=${branchId}`, tenantId),
  ]);

  return {
    tenantId,
    branchId,
    snapshotAt: new Date().toISOString(),
    products: products ?? [],
    stockBalances: stockBalances ?? [],
  };
}

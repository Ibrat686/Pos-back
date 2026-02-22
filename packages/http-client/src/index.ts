// ─────────────────────────────────────────────
// @pos/http-client — Public API
// ─────────────────────────────────────────────

export {
  InternalHttpClient,
  createServiceClient,
  createAuthClient,
  createInventoryClient,
  createSalesClient,
  createAnalyticsClient,
  createAIClient,
} from './client';

export type { HttpClientOptions, RequestOptions, HttpResponse } from './client';

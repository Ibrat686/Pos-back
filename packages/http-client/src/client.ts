import { ServiceUnavailableError } from '@pos/shared';
import { createLogger } from '@pos/observability';

// ─────────────────────────────────────────────
// Typed Inter-Service HTTP Client
// Adds: retry, timeout, internal auth header
// ─────────────────────────────────────────────

const log = createLogger({ service: 'http-client' });

export interface HttpClientOptions {
  baseUrl: string;
  serviceName: string;
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: unknown;
  headers?: Record<string, string>;
  /** Pass-through tenant context */
  tenantId?: string;
  /** Pass-through auth token for user-context internal calls */
  authToken?: string;
  /** Override timeout for this request */
  timeoutMs?: number;
}

export interface HttpResponse<T = unknown> {
  status: number;
  data: T;
  headers: Record<string, string>;
}

export class InternalHttpClient {
  private readonly baseUrl: string;
  private readonly serviceName: string;
  private readonly timeoutMs: number;
  private readonly retries: number;
  private readonly retryDelayMs: number;
  private readonly apiKey: string;

  constructor(options: HttpClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.serviceName = options.serviceName;
    this.timeoutMs = options.timeoutMs ?? 10000;
    this.retries = options.retries ?? 2;
    this.retryDelayMs = options.retryDelayMs ?? 500;
    this.apiKey = process.env.INTERNAL_API_KEY ?? '';
  }

  async get<T>(path: string, opts?: Omit<RequestOptions, 'method' | 'path' | 'body'>): Promise<HttpResponse<T>> {
    return this.request<T>({ method: 'GET', path, ...opts });
  }

  async post<T>(path: string, body: unknown, opts?: Omit<RequestOptions, 'method' | 'path' | 'body'>): Promise<HttpResponse<T>> {
    return this.request<T>({ method: 'POST', path, body, ...opts });
  }

  async put<T>(path: string, body: unknown, opts?: Omit<RequestOptions, 'method' | 'path' | 'body'>): Promise<HttpResponse<T>> {
    return this.request<T>({ method: 'PUT', path, body, ...opts });
  }

  async patch<T>(path: string, body: unknown, opts?: Omit<RequestOptions, 'method' | 'path' | 'body'>): Promise<HttpResponse<T>> {
    return this.request<T>({ method: 'PATCH', path, body, ...opts });
  }

  async delete<T>(path: string, opts?: Omit<RequestOptions, 'method' | 'path' | 'body'>): Promise<HttpResponse<T>> {
    return this.request<T>({ method: 'DELETE', path, ...opts });
  }

  private async request<T>(opts: RequestOptions, attempt = 1): Promise<HttpResponse<T>> {
    const url = `${this.baseUrl}${opts.path}`;
    const timeoutMs = opts.timeoutMs ?? this.timeoutMs;

    const headers: Record<string, string> = {
      'content-type': 'application/json',
      'x-internal-api-key': this.apiKey,
      'x-source-service': this.serviceName,
      ...(opts.tenantId ? { 'x-tenant-id': opts.tenantId } : {}),
      ...(opts.authToken ? { authorization: `Bearer ${opts.authToken}` } : {}),
      ...(opts.headers ?? {}),
    };

    const controller = new AbortController();
    const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: opts.method ?? 'GET',
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: controller.signal,
      });

      const respHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        respHeaders[key] = value;
      });

      let data: T;
      const contentType = response.headers.get('content-type') ?? '';
      if (contentType.includes('application/json')) {
        data = (await response.json()) as T;
      } else {
        data = (await response.text()) as unknown as T;
      }

      log.debug(
        { url, method: opts.method, status: response.status, attempt },
        'Internal HTTP request',
      );

      return { status: response.status, data, headers: respHeaders };
    } catch (err) {
      clearTimeout(timeoutHandle);

      const isRetryable =
        err instanceof Error &&
        (err.name === 'AbortError' ||
          err.message.includes('ECONNREFUSED') ||
          err.message.includes('ENOTFOUND'));

      if (isRetryable && attempt <= this.retries) {
        log.warn(
          { url, attempt, maxRetries: this.retries, err },
          'Internal HTTP request failed — retrying',
        );
        await sleep(this.retryDelayMs * attempt);
        return this.request<T>(opts, attempt + 1);
      }

      log.error({ url, err }, 'Internal HTTP request failed after retries');
      throw new ServiceUnavailableError(this.serviceName);
    } finally {
      clearTimeout(timeoutHandle);
    }
  }
}

/** Factory — create typed clients per service */
export function createServiceClient(options: HttpClientOptions): InternalHttpClient {
  return new InternalHttpClient(options);
}

/** Pre-configured clients using env vars */
export function createAuthClient(): InternalHttpClient {
  return createServiceClient({
    baseUrl: process.env.AUTH_SERVICE_URL ?? 'http://localhost:3001',
    serviceName: 'auth-service',
  });
}

export function createInventoryClient(): InternalHttpClient {
  return createServiceClient({
    baseUrl: process.env.INVENTORY_SERVICE_URL ?? 'http://localhost:3004',
    serviceName: 'inventory-service',
  });
}

export function createSalesClient(): InternalHttpClient {
  return createServiceClient({
    baseUrl: process.env.SALES_SERVICE_URL ?? 'http://localhost:3003',
    serviceName: 'sales-service',
  });
}

export function createAnalyticsClient(): InternalHttpClient {
  return createServiceClient({
    baseUrl: process.env.ANALYTICS_SERVICE_URL ?? 'http://localhost:3006',
    serviceName: 'analytics-service',
  });
}

export function createAIClient(): InternalHttpClient {
  return createServiceClient({
    baseUrl: process.env.AI_ORCHESTRATOR_URL ?? 'http://localhost:3010',
    serviceName: 'ai-orchestrator',
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

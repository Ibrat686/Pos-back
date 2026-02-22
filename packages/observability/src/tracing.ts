// ─────────────────────────────────────────────
// OpenTelemetry — Minimal Wiring
// Replace with full SDK when ready for prod observability
// ─────────────────────────────────────────────
import { randomUUID } from 'crypto';

export interface TraceContext {
  traceId: string;
  spanId: string;
  serviceName: string;
}

/** Generate a minimal trace context for correlation IDs */
export function createTraceContext(serviceName: string): TraceContext {
  return {
    traceId: randomUUID().replace(/-/g, ''),
    spanId: randomUUID().replace(/-/g, '').slice(0, 16),
    serviceName,
  };
}

/** Extract trace context from HTTP headers (W3C traceparent) */
export function extractTraceFromHeader(traceparent: string | undefined): Partial<TraceContext> {
  if (!traceparent) return {};
  // Format: 00-<traceId>-<spanId>-<flags>
  const parts = traceparent.split('-');
  if (parts.length !== 4) return {};
  return {
    traceId: parts[1],
    spanId: parts[2],
  };
}

/** Build W3C traceparent header value */
export function buildTraceparent(ctx: TraceContext): string {
  return `00-${ctx.traceId}-${ctx.spanId}-01`;
}

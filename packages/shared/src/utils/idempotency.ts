// ─────────────────────────────────────────────
// Idempotency Utilities
// ─────────────────────────────────────────────
import { randomUUID } from 'crypto';

/**
 * Generate a deterministic idempotency key from components.
 * Useful for generating keys server-side from known inputs.
 */
export function buildIdempotencyKey(...parts: string[]): string {
  return parts.join(':');
}

/** Generate a random idempotency key (UUID) */
export function generateIdempotencyKey(): string {
  return randomUUID();
}

/** Validate that an idempotency key is present and non-empty */
export function validateIdempotencyKey(key: string | undefined): key is string {
  return typeof key === 'string' && key.trim().length > 0 && key.length <= 128;
}

import { describe, it, expect } from 'vitest';
import {
  buildIdempotencyKey,
  generateIdempotencyKey,
  validateIdempotencyKey,
} from '@pos/shared';

describe('buildIdempotencyKey', () => {
  it('produces a deterministic key from components', () => {
    const key1 = buildIdempotencyKey('tenant1', 'user1', 'order', 'abc');
    const key2 = buildIdempotencyKey('tenant1', 'user1', 'order', 'abc');
    expect(key1).toBe(key2);
  });

  it('produces different keys for different tenants', () => {
    const key1 = buildIdempotencyKey('tenant1', 'user1', 'order', 'abc');
    const key2 = buildIdempotencyKey('tenant2', 'user1', 'order', 'abc');
    expect(key1).not.toBe(key2);
  });

  it('produces different keys for different nonces', () => {
    const key1 = buildIdempotencyKey('tenant1', 'user1', 'order', 'abc');
    const key2 = buildIdempotencyKey('tenant1', 'user1', 'order', 'xyz');
    expect(key1).not.toBe(key2);
  });

  it('returns a non-empty string', () => {
    const key = buildIdempotencyKey('t1', 'u1', 'op', 'n1');
    expect(typeof key).toBe('string');
    expect(key.length).toBeGreaterThan(0);
  });
});

describe('generateIdempotencyKey', () => {
  it('generates unique keys on each call', () => {
    const keys = new Set(Array.from({ length: 100 }, () => generateIdempotencyKey()));
    expect(keys.size).toBe(100);
  });

  it('returns a non-empty string', () => {
    const key = generateIdempotencyKey();
    expect(typeof key).toBe('string');
    expect(key.length).toBeGreaterThan(0);
  });
});

describe('validateIdempotencyKey', () => {
  it('accepts a valid key', () => {
    expect(validateIdempotencyKey('valid-key-123')).toBe(true);
  });

  it('accepts a UUID key', () => {
    expect(validateIdempotencyKey('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
  });

  it('returns false for empty string', () => {
    expect(validateIdempotencyKey('')).toBe(false);
  });

  it('returns false for key exceeding max length', () => {
    const tooLong = 'a'.repeat(129);
    expect(validateIdempotencyKey(tooLong)).toBe(false);
  });

  it('returns false for undefined', () => {
    expect(validateIdempotencyKey(undefined as unknown as string)).toBe(false);
  });
});

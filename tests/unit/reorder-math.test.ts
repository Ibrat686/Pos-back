import { describe, it, expect } from 'vitest';

// ── Reorder Math Utilities ─────────────────────
// These pure functions live alongside the inventory service logic.
// Tested here in isolation.

/** Days of stock remaining given current qty and avg daily sales */
function daysOfStock(qty: number, avgDailySales: number): number {
  if (avgDailySales <= 0) return Infinity;
  return qty / avgDailySales;
}

/** Suggested reorder quantity using EOQ-simplified model */
function suggestReorderQty(
  avgDailySales: number,
  leadTimeDays: number,
  safetyDays = 3,
  packSize = 1,
): number {
  const rawQty = Math.ceil((avgDailySales * (leadTimeDays + safetyDays)) / packSize) * packSize;
  return Math.max(rawQty, packSize);
}

/** Whether a product is below its reorder point */
function needsReorder(currentQty: number, reorderPoint: number): boolean {
  return currentQty <= reorderPoint;
}

describe('daysOfStock', () => {
  it('returns correct days', () => {
    expect(daysOfStock(100, 10)).toBe(10);
  });

  it('returns Infinity for zero sales', () => {
    expect(daysOfStock(50, 0)).toBe(Infinity);
  });

  it('returns 0 for zero stock', () => {
    expect(daysOfStock(0, 5)).toBe(0);
  });
});

describe('suggestReorderQty', () => {
  it('suggests enough qty to cover lead time + safety', () => {
    // 10 sales/day, 3 day lead, 3 day safety = 60
    expect(suggestReorderQty(10, 3, 3)).toBe(60);
  });

  it('rounds up to pack size', () => {
    // 7 sales/day, 2 day lead, 3 day safety = 35 → rounded to pack of 12 = 36
    expect(suggestReorderQty(7, 2, 3, 12)).toBe(36);
  });

  it('minimum is one pack', () => {
    expect(suggestReorderQty(0.1, 1, 0, 24)).toBe(24);
  });
});

describe('needsReorder', () => {
  it('returns true when below reorder point', () => {
    expect(needsReorder(5, 10)).toBe(true);
  });

  it('returns true when exactly at reorder point', () => {
    expect(needsReorder(10, 10)).toBe(true);
  });

  it('returns false when above reorder point', () => {
    expect(needsReorder(11, 10)).toBe(false);
  });
});

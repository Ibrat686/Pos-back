import { PAGINATION } from '../constants';
import type { PaginationQuery } from '../types';

// ─────────────────────────────────────────────
// Pagination Utilities
// ─────────────────────────────────────────────

export function normalizePagination(query: PaginationQuery): { page: number; limit: number; skip: number } {
  const page = Math.max(1, query.page ?? PAGINATION.DEFAULT_PAGE);
  const limit = Math.min(
    PAGINATION.MAX_LIMIT,
    Math.max(1, query.limit ?? PAGINATION.DEFAULT_LIMIT),
  );
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

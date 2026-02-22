import type { ApiResponse, PaginatedResult } from '../types';
import { AppError } from './errors';
import { ZodError } from 'zod';

// ─────────────────────────────────────────────
// Response Helpers (framework-agnostic)
// ─────────────────────────────────────────────

/** Build a success API response body */
export function successBody<T>(data: T): ApiResponse<T> {
  return { success: true, data };
}

/** Build an error API response body */
export function errorBody(err: unknown): { body: ApiResponse; statusCode: number } {
  if (err instanceof ZodError) {
    return {
      statusCode: 422,
      body: {
        success: false,
        error: err.errors.map(e => `${e.path.join('.')}: ${e.message}`).join('; '),
        code: 'VALIDATION_ERROR',
      },
    };
  }
  if (err instanceof AppError) {
    return {
      statusCode: err.statusCode,
      body: { success: false, error: err.message, code: err.code },
    };
  }
  return {
    statusCode: 500,
    body: { success: false, error: 'Internal server error', code: 'INTERNAL_ERROR' },
  };
}

/** Build a paginated result object */
export function paginate<T>(
  data: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedResult<T> {
  return {
    data,
    total,
    page,
    limit,
    hasMore: page * limit < total,
  };
}

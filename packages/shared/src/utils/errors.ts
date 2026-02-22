// ─────────────────────────────────────────────
// Domain Errors — HTTP-status-aware
// ─────────────────────────────────────────────

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number = 400,
  ) {
    super(message);
    this.name = 'AppError';
    // Maintain proper prototype chain in transpiled TS
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    super('NOT_FOUND', id ? `${resource} not found: ${id}` : `${resource} not found`, 404);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super('UNAUTHORIZED', message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super('FORBIDDEN', message, 403);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super('CONFLICT', message, 409);
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super('VALIDATION_ERROR', message, 422);
  }
}

export class TenantIsolationError extends AppError {
  constructor() {
    super('TENANT_ISOLATION_VIOLATION', 'Cross-tenant access denied', 403);
  }
}

export class AIBudgetExceededError extends AppError {
  constructor() {
    super('AI_BUDGET_EXCEEDED', 'Monthly AI budget exceeded', 429);
  }
}

export class AIProviderError extends AppError {
  constructor(message = 'AI provider unavailable') {
    super('AI_PROVIDER_ERROR', message, 503);
  }
}

export class ToolNotAllowedError extends AppError {
  constructor(toolName: string) {
    super('TOOL_NOT_ALLOWED', `Tool not in whitelist: ${toolName}`, 403);
  }
}

export class InsufficientStockError extends AppError {
  constructor(productId: string) {
    super('INSUFFICIENT_STOCK', `Insufficient stock for product: ${productId}`, 409);
  }
}

export class ShiftNotOpenError extends AppError {
  constructor() {
    super('SHIFT_NOT_OPEN', 'No open shift found for this cashier', 409);
  }
}

export class RefundExceedsPaymentError extends AppError {
  constructor() {
    super('REFUND_EXCEEDS_PAYMENT', 'Refund amount exceeds original payment', 422);
  }
}

export class IdempotencyConflictError extends AppError {
  constructor(key: string) {
    super('IDEMPOTENCY_CONFLICT', `Duplicate request with key: ${key}`, 409);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(service: string) {
    super('SERVICE_UNAVAILABLE', `Service unavailable: ${service}`, 503);
  }
}

/** Type guard */
export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}

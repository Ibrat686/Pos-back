import pino from 'pino';

// ─────────────────────────────────────────────
// Pino Logger — replaces Winston
// ─────────────────────────────────────────────

export interface LoggerOptions {
  service: string;
  level?: string;
  pretty?: boolean;
}

export function createLogger(options: LoggerOptions): pino.Logger {
  const isDev = process.env.NODE_ENV !== 'production';
  const pretty = options.pretty ?? isDev;

  return pino({
    name: options.service,
    level: options.level ?? process.env.LOG_LEVEL ?? (isDev ? 'debug' : 'info'),
    ...(pretty
      ? {
          transport: {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'SYS:standard',
              ignore: 'pid,hostname',
            },
          },
        }
      : {
          formatters: {
            level: (label: string) => ({ level: label }),
          },
          timestamp: pino.stdTimeFunctions.isoTime,
        }),
    serializers: {
      err: pino.stdSerializers.err,
      req: pino.stdSerializers.req,
      res: pino.stdSerializers.res,
    },
    base: {
      service: options.service,
      env: process.env.NODE_ENV ?? 'development',
    },
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers["x-internal-api-key"]',
        '*.password',
        '*.passwordHash',
        '*.refreshToken',
        '*.token',
        '*.secret',
      ],
      censor: '[REDACTED]',
    },
  });
}

/** Create a child logger scoped to a request/tenant */
export function createRequestLogger(
  base: pino.Logger,
  meta: {
    tenantId?: string;
    userId?: string;
    requestId?: string;
    traceId?: string;
  },
): pino.Logger {
  return base.child(meta);
}

/** Log an AI audit event (never PII) */
export function logAIEvent(
  log: pino.Logger,
  event: {
    type: 'ai.chat' | 'ai.tool_call' | 'ai.job' | 'ai.context_build' | 'ai.budget_check';
    tenantId: string;
    userId: string;
    sessionId?: string;
    jobId?: string;
    toolName?: string;
    inputTokens?: number;
    outputTokens?: number;
    costUsd?: number;
    durationMs?: number;
    success: boolean;
    error?: string;
  },
): void {
  log.info({ event }, 'ai.event');
}

export type Logger = pino.Logger;

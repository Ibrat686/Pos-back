import mongoose, { Schema, Document } from 'mongoose';
import { createLogger } from '@pos/observability';

const log = createLogger({ service: 'ai-orchestrator:audit' });

interface AuditEntry {
  tenantId: string;
  userId: string;
  sessionId?: string;
  jobId?: string;
  type: 'chat' | 'tool_call' | 'job' | 'context_build';
  inputTokens?: number;
  outputTokens?: number;
  toolName?: string;
  success?: boolean;
  error?: string;
}

interface AuditDoc extends AuditEntry, Document {}

const AuditSchema = new Schema<AuditDoc>(
  {
    tenantId: { type: String, required: true, index: true },
    userId: String,
    sessionId: String,
    jobId: String,
    type: String,
    inputTokens: Number,
    outputTokens: Number,
    toolName: String,
    success: Boolean,
    error: String,
  },
  { timestamps: true },
);

AuditSchema.index({ tenantId: 1, createdAt: -1 });

const AuditModel = mongoose.model<AuditDoc>('AIAuditLog', AuditSchema);

export class AuditService {
  async log(entry: AuditEntry): Promise<void> {
    try {
      await AuditModel.create(entry);
    } catch (err) {
      // Never fail a request because of audit failure — just log it
      log.error({ err, entry }, 'audit.log.failed');
    }
  }

  async query(tenantId: string, params: { from?: string; to?: string; userId?: string; limit?: number }) {
    const filter: Record<string, unknown> = { tenantId };
    if (params.from || params.to) {
      filter.createdAt = {};
      if (params.from) (filter.createdAt as Record<string, unknown>)['$gte'] = new Date(params.from);
      if (params.to) (filter.createdAt as Record<string, unknown>)['$lte'] = new Date(params.to);
    }
    if (params.userId) filter.userId = params.userId;

    return AuditModel.find(filter).sort({ createdAt: -1 }).limit(params.limit ?? 100);
  }
}

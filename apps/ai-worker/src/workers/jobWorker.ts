import mongoose, { Schema, Document } from 'mongoose';
import type { AIJobType } from '@pos/shared';
import { createLogger } from '@pos/observability';
const logger = createLogger({ service: 'app' });

// ─────────────────────────────────────────────
// AI Job Worker
// Polls for pending AI jobs and processes them.
// In production: replace polling with RabbitMQ/BullMQ consumer.
// ─────────────────────────────────────────────

const POLL_INTERVAL_MS = 5_000;
const INTERNAL_SECRET = process.env.INTERNAL_API_SECRET ?? '';

interface JobDoc extends Document {
  tenantId: string;
  userId: string;
  type: AIJobType;
  params: Record<string, unknown>;
  status: string;
  result?: unknown;
  errorMessage?: string;
  idempotencyKey: string;
}

const JobSchema = new Schema<JobDoc>(
  {
    tenantId: String, userId: String, type: String,
    params: Schema.Types.Mixed, status: String,
    result: Schema.Types.Mixed, errorMessage: String,
    idempotencyKey: String,
  },
  { timestamps: true },
);
const JobModel = mongoose.model<JobDoc>('AIJob', JobSchema);

export class JobWorker {
  private running = false;

  async start(): Promise<void> {
    this.running = true;
    this.poll();
  }

  stop(): void { this.running = false; }

  private poll(): void {
    if (!this.running) return;
    setTimeout(async () => {
      try {
        await this.processPending();
      } catch (err) {
        logger.error('job.worker.poll.error', { err });
      }
      this.poll();
    }, POLL_INTERVAL_MS);
  }

  private async processPending(): Promise<void> {
    const job = await JobModel.findOneAndUpdate(
      { status: 'pending' },
      { status: 'processing' },
      { new: true, sort: { createdAt: 1 } },
    );
    if (!job) return;

    logger.info('job.worker.processing', { jobId: job._id, type: job.type, tenantId: job.tenantId });

    try {
      const result = await this.runJob(job);
      await JobModel.findByIdAndUpdate(job._id, { status: 'completed', result });
      logger.info('job.worker.completed', { jobId: job._id });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      await JobModel.findByIdAndUpdate(job._id, { status: 'failed', errorMessage: msg });
      logger.error('job.worker.failed', { jobId: job._id, err });
    }
  }

  private async runJob(job: JobDoc): Promise<unknown> {
    switch (job.type) {
      case 'report.generate':
        return this.callOrchestratorTool(job.tenantId, job.userId, 'generate_report_pdf', job.params);
      case 'reorder.suggest':
        return this.callOrchestratorTool(job.tenantId, job.userId, 'create_purchase_order_draft', job.params);
      case 'forecast.sales':
        return this.callOrchestratorTool(job.tenantId, job.userId, 'get_sales_timeseries', job.params);
      default:
        throw new Error(`Unknown job type: ${job.type}`);
    }
  }

  private async callOrchestratorTool(
    tenantId: string,
    _userId: string,
    toolName: string,
    params: Record<string, unknown>,
  ): Promise<unknown> {
    const url = `http://localhost:${process.env.PORT_AI_ORCHESTRATOR ?? 3010}/internal/tools`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': INTERNAL_SECRET,
        'x-tenant-id': tenantId,
        'x-tool-name': toolName,
      },
      body: JSON.stringify({ toolName, params }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!resp.ok) throw new Error(`Tool call failed: ${resp.status}`);
    const json = await resp.json() as { data: unknown };
    return json.data;
  }
}

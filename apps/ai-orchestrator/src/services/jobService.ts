import mongoose, { Schema, Document } from 'mongoose';
import type { AIJob, AIJobStatus, AIJobType } from '@pos/shared';
import { NotFoundError, TenantIsolationError, ConflictError } from '@pos/shared';
import { createLogger } from '@pos/observability';
const logger = createLogger({ service: 'app' });

interface JobDoc extends Omit<AIJob, 'id'>, Document {}

const JobSchema = new Schema<JobDoc>(
  {
    tenantId: { type: String, required: true, index: true },
    userId: String,
    type: { type: String, enum: ['report.generate', 'forecast.sales', 'reorder.suggest'] },
    params: Schema.Types.Mixed,
    status: { type: String, enum: ['pending', 'processing', 'completed', 'failed', 'cancelled'], default: 'pending' },
    result: Schema.Types.Mixed,
    errorMessage: String,
    idempotencyKey: { type: String, unique: true },
  },
  { timestamps: true },
);

JobSchema.index({ tenantId: 1, status: 1 });

const JobModel = mongoose.model<JobDoc>('AIJob', JobSchema);

export class JobService {
  async create(tenantId: string, userId: string, body: { type: AIJobType; params: Record<string, unknown>; idempotencyKey: string }): Promise<AIJob> {
    // Idempotency check
    const existing = await JobModel.findOne({ idempotencyKey: body.idempotencyKey });
    if (existing) {
      if (existing.tenantId !== tenantId) throw new TenantIsolationError();
      return this.toJob(existing);
    }

    const job = await JobModel.create({
      tenantId, userId,
      type: body.type,
      params: body.params,
      status: 'pending',
      idempotencyKey: body.idempotencyKey,
    });

    logger.info('ai.job.created', { tenantId, userId, jobId: job._id, type: body.type });

    // In production: enqueue to RabbitMQ/BullMQ
    // For now: process inline (async, don't await)
    this.processAsync(job._id.toString(), tenantId).catch(err =>
      logger.error('ai.job.process.error', { jobId: job._id, err })
    );

    return this.toJob(job);
  }

  async get(tenantId: string, jobId: string): Promise<AIJob> {
    const job = await JobModel.findById(jobId);
    if (!job) throw new NotFoundError('Job', jobId);
    if (job.tenantId !== tenantId) throw new TenantIsolationError();
    return this.toJob(job);
  }

  async list(tenantId: string, userId: string, status?: string): Promise<AIJob[]> {
    const filter: Record<string, unknown> = { tenantId, userId };
    if (status) filter.status = status;
    const jobs = await JobModel.find(filter).sort({ createdAt: -1 }).limit(50);
    return jobs.map(j => this.toJob(j));
  }

  async cancel(tenantId: string, userId: string, jobId: string): Promise<void> {
    const job = await JobModel.findById(jobId);
    if (!job) throw new NotFoundError('Job', jobId);
    if (job.tenantId !== tenantId) throw new TenantIsolationError();
    if (!['pending', 'processing'].includes(job.status)) {
      throw new ConflictError(`Job cannot be cancelled in status: ${job.status}`);
    }
    await JobModel.findByIdAndUpdate(jobId, { status: 'cancelled' });
  }

  private async processAsync(jobId: string, _tenantId: string): Promise<void> {
    // TODO: implement with queue worker (ai-worker service)
    // For now: simulate processing
    await JobModel.findByIdAndUpdate(jobId, { status: 'processing' });
    // ... actual processing in ai-worker
  }

  private toJob(doc: JobDoc): AIJob {
    return {
      id: doc._id.toString(),
      tenantId: doc.tenantId,
      userId: doc.userId,
      type: doc.type as AIJobType,
      params: doc.params as Record<string, unknown>,
      status: doc.status as AIJobStatus,
      result: doc.result,
      errorMessage: doc.errorMessage,
      idempotencyKey: doc.idempotencyKey,
      createdAt: doc.createdAt as Date,
      updatedAt: doc.updatedAt as Date,
    };
  }
}

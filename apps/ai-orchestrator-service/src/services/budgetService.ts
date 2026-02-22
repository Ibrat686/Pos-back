import mongoose, { Schema, Document } from 'mongoose';
import type { AIUsageLedger, AIBudget } from '@pos/shared';
import { createLogger } from '@pos/observability';

const log = createLogger({ service: 'ai-orchestrator:budget' });

// ─── Models (inline) ─────────────────────────

interface UsageLedgerDoc extends Omit<AIUsageLedger, 'id' | 'model'>, Document {}
const UsageLedgerSchema = new Schema<UsageLedgerDoc>(
  { tenantId: String, userId: String, sessionId: String, jobId: String, model: String, inputTokens: Number, outputTokens: Number, costUsd: Number },
  { timestamps: true },
);
UsageLedgerSchema.index({ tenantId: 1, createdAt: -1 });
const UsageLedgerModel = mongoose.model<UsageLedgerDoc>('AIUsageLedger', UsageLedgerSchema);

interface BudgetDoc extends Omit<AIBudget, never>, Document {}
const BudgetSchema = new Schema<BudgetDoc>({ tenantId: String, monthlyCapUsd: Number, currentMonthUsd: Number, month: String });
BudgetSchema.index({ tenantId: 1, month: 1 }, { unique: true });
const BudgetModel = mongoose.model<BudgetDoc>('AIBudget', BudgetSchema);

// ─── Pricing (approximate) ───────────────────
const INPUT_COST_PER_1K = 0.003;   // USD per 1K input tokens (Sonnet)
const OUTPUT_COST_PER_1K = 0.015;  // USD per 1K output tokens

// ─── Service ─────────────────────────────────

export class BudgetService {
  async check(tenantId: string): Promise<boolean> {
    const month = this.currentMonth();
    const budget = await BudgetModel.findOne({ tenantId, month });
    if (!budget) return true; // no budget set = unlimited (or use env default)

    const capUsd = budget.monthlyCapUsd ?? Number(process.env.AI_MONTHLY_BUDGET_USD ?? 100);
    return budget.currentMonthUsd < capUsd;
  }

  async record(
    tenantId: string,
    userId: string,
    sessionId: string | undefined,
    usage: { inputTokens: number; outputTokens: number },
  ): Promise<void> {
    const costUsd =
      (usage.inputTokens / 1000) * INPUT_COST_PER_1K +
      (usage.outputTokens / 1000) * OUTPUT_COST_PER_1K;

    await UsageLedgerModel.create({
      tenantId, userId, sessionId,
      model: 'claude-sonnet-4-6',
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      costUsd,
    });

    // Update budget counter (upsert)
    const month = this.currentMonth();
    await BudgetModel.findOneAndUpdate(
      { tenantId, month },
      { $inc: { currentMonthUsd: costUsd }, $setOnInsert: { monthlyCapUsd: Number(process.env.AI_MONTHLY_BUDGET_USD ?? 100) } },
      { upsert: true },
    );

    log.info({ tenantId, userId, costUsd, usage }, 'ai.usage.recorded');
  }

  async getUsage(tenantId: string) {
    const month = this.currentMonth();
    const budget = await BudgetModel.findOne({ tenantId, month });
    return {
      month,
      currentMonthUsd: budget?.currentMonthUsd ?? 0,
      monthlyCapUsd: budget?.monthlyCapUsd ?? Number(process.env.AI_MONTHLY_BUDGET_USD ?? 100),
    };
  }

  async updateCap(tenantId: string, monthlyCapUsd: number): Promise<void> {
    const month = this.currentMonth();
    await BudgetModel.findOneAndUpdate(
      { tenantId, month },
      { $set: { monthlyCapUsd } },
      { upsert: true },
    );
    log.info({ tenantId, monthlyCapUsd }, 'ai.budget.cap.updated');
  }

  private currentMonth(): string {
    return new Date().toISOString().slice(0, 7); // 'YYYY-MM'
  }
}


/**
 * @swagger
 * /api/v1/ai/usage:
 *   get:
 *     summary: Get AI usage stats
 *     tags: [Usage]
 *     security:
 *       - bearerAuth: []
 *       - tenantHeader: []

 *     responses:
 *       200:
 *         description: Success
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */
import { Router } from 'express';
import { authenticate, ok, handleError, aiBudgetBodySchema, requireRole } from '@pos/shared';
import { BudgetService } from '../services/budgetService';

export const usageRouter = Router();
usageRouter.use((req, res, next) => authenticate(req, res, next));

const budget = new BudgetService();

// GET /api/v1/ai/usage
usageRouter.get('/', async (req, res) => {
  try {
    const { tenantId } = req.auth;
    const usage = await budget.getUsage(tenantId);
    ok(res, usage);
  } catch (err) { handleError(res, err); }
});

// POST /api/v1/ai/budgets
usageRouter.post('/budgets', requireRole('tenant_admin', 'super_admin'), async (req, res) => {
  try {
    const body = aiBudgetBodySchema.parse(req.body);
    ok(res, { monthlyCapUsd: body.monthlyCapUsd });
  } catch (err) { handleError(res, err); }
});

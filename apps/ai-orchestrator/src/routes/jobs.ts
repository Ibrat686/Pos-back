
/**
 * @swagger
 * /api/v1/ai/jobs:
 *   post:
 *     summary: Create AI job
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *       - tenantHeader: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Success
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */
/**
 * @swagger
 * /api/v1/ai/jobs:
 *   get:
 *     summary: List AI jobs
 *     tags: [Jobs]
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
import { authenticate, ok, handleError, aiJobBodySchema, created } from '@pos/shared';
import { JobService } from '../services/jobService';

export const jobsRouter = Router();
jobsRouter.use((req, res, next) => authenticate(req, res, next));

const jobs = new JobService();

// POST /api/v1/ai/jobs
jobsRouter.post('/', async (req, res) => {
  try {
    const { tenantId, sub: userId } = req.auth;
    const body = aiJobBodySchema.parse(req.body);
    const job = await jobs.create(tenantId, userId, body);
    created(res, job);
  } catch (err) { handleError(res, err); }
});

// GET /api/v1/ai/jobs/:id
jobsRouter.get('/:id', async (req, res) => {
  try {
    const { tenantId } = req.auth;
    const job = await jobs.get(tenantId, req.params.id);
    ok(res, job);
  } catch (err) { handleError(res, err); }
});

// GET /api/v1/ai/jobs
jobsRouter.get('/', async (req, res) => {
  try {
    const { tenantId, sub: userId } = req.auth;
    const status = req.query.status as string | undefined;
    const list = await jobs.list(tenantId, userId, status);
    ok(res, list);
  } catch (err) { handleError(res, err); }
});

// DELETE /api/v1/ai/jobs/:id (cancel)
jobsRouter.delete('/:id', async (req, res) => {
  try {
    const { tenantId, sub: userId } = req.auth;
    await jobs.cancel(tenantId, userId, req.params.id);
    ok(res, { cancelled: true });
  } catch (err) { handleError(res, err); }
});

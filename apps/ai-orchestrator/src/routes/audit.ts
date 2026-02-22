
/**
 * @swagger
 * /api/v1/ai/audit:
 *   get:
 *     summary: Get audit logs
 *     tags: [Audit]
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
import { authenticate, ok, handleError, requireRole } from '@pos/shared';
import { AuditService } from '../services/auditService';

export const auditRouter = Router();
auditRouter.use(authenticate);
auditRouter.use(requireRole('tenant_admin', 'super_admin', 'manager'));

const audit = new AuditService();

// GET /api/v1/ai/audit
auditRouter.get('/', async (req, res) => {
  try {
    const { tenantId } = req.auth;
    const logs = await audit.query(tenantId, {
      from: req.query.from as string,
      to: req.query.to as string,
      userId: req.query.actorId as string,
    });
    ok(res, logs);
  } catch (err) { handleError(res, err); }
});

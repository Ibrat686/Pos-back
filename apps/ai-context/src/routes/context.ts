import { Router, Request } from 'express';
import { ok, handleError } from '@pos/shared';
import { ContextFetcher } from '../services/contextFetcher';

export const contextRouter = Router();
const fetcher = new ContextFetcher();

// GET /internal/context/:type
// Called by ai-orchestrator to get aggregated, PII-free context packs
contextRouter.get('/:type', async (req: Request, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) { res.status(400).json({ success: false, error: 'Missing x-tenant-id' }); return; }

    const data = await fetcher.fetch(tenantId, req.params.type);
    ok(res, data);
  } catch (err) { handleError(res, err); }
});

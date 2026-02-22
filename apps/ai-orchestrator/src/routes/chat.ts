
/**
 * @swagger
 * /api/v1/ai/chat:
 *   post:
 *     summary: Send chat message to AI
 *     tags: [Chat]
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
 * /api/v1/ai/chat/sessions:
 *   get:
 *     summary: Get chat sessions
 *     tags: [Chat]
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
import { authenticate, authenticate as _auth, ok, handleError, aiChatBodySchema, AIBudgetExceededError } from '@pos/shared';
import { ClaudeService } from '../services/claudeService';
import { BudgetService } from '../services/budgetService';
import { AuditService } from '../services/auditService';
import { SessionService } from '../services/sessionService';

export const chatRouter = Router();
chatRouter.use((req, res, next) => authenticate(req, res, next));

const claude = new ClaudeService();
const budget = new BudgetService();
const audit = new AuditService();
const sessions = new SessionService();

// POST /api/v1/ai/chat
chatRouter.post('/', async (req, res) => {
  try {
    const { tenantId, sub: userId, role } = req.auth;
    const body = aiChatBodySchema.parse(req.body);

    // 1. Budget check
    const withinBudget = await budget.check(tenantId);
    if (!withinBudget) throw new AIBudgetExceededError();

    // 2. Get or create session
    const session = await sessions.getOrCreate(tenantId, userId, body.sessionId, body.mode);

    // 3. Call Claude (with tenant-scoped context)
    const result = await claude.chat({
      tenantId,
      userId,
      role,
      session,
      message: body.message,
      mode: body.mode,
      contextScopes: body.contextScopes,
    });

    // 4. Save message, update usage
    await sessions.appendMessage(session.id, { role: 'user', content: body.message, createdAt: new Date() });
    await sessions.appendMessage(session.id, { role: 'assistant', content: result.content, toolCalls: result.toolCalls, createdAt: new Date() });
    await budget.record(tenantId, userId, session.id, result.usage);

    // 5. Audit
    await audit.log({ tenantId, userId, sessionId: session.id, type: 'chat', inputTokens: result.usage.inputTokens, outputTokens: result.usage.outputTokens });

    ok(res, {
      sessionId: session.id,
      message: result.content,
      toolCalls: result.toolCalls,
    });
  } catch (err) {
    handleError(res, err);
  }
});

// POST /api/v1/ai/chat/stream — SSE
chatRouter.post('/stream', async (req, res) => {
  try {
    const { tenantId, sub: userId, role } = req.auth;
    const body = aiChatBodySchema.parse(req.body);

    const withinBudget = await budget.check(tenantId);
    if (!withinBudget) throw new AIBudgetExceededError();

    const session = await sessions.getOrCreate(tenantId, userId, body.sessionId, body.mode);

    // SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    await claude.chatStream({
      tenantId, userId, role, session,
      message: body.message, mode: body.mode, contextScopes: body.contextScopes,
      onChunk: (chunk) => res.write(`data: ${JSON.stringify({ chunk })}\n\n`),
      onDone: async (result) => {
        await sessions.appendMessage(session.id, { role: 'user', content: body.message, createdAt: new Date() });
        await sessions.appendMessage(session.id, { role: 'assistant', content: result.content, toolCalls: result.toolCalls, createdAt: new Date() });
        await budget.record(tenantId, userId, session.id, result.usage);
        await audit.log({ tenantId, userId, sessionId: session.id, type: 'chat', inputTokens: result.usage.inputTokens, outputTokens: result.usage.outputTokens });
        res.write(`data: ${JSON.stringify({ done: true, sessionId: session.id })}\n\n`);
        res.end();
      },
    });
  } catch (err) {
    handleError(res, err);
  }
});

// GET /api/v1/ai/chat/sessions
chatRouter.get('/sessions', async (req, res) => {
  try {
    const { tenantId, sub: userId } = req.auth;
    const list = await sessions.list(tenantId, userId);
    ok(res, list);
  } catch (err) {
    handleError(res, err);
  }
});

// DELETE /api/v1/ai/chat/sessions/:id
chatRouter.delete('/sessions/:id', async (req, res) => {
  try {
    const { tenantId, sub: userId } = req.auth;
    await sessions.delete(tenantId, userId, req.params.id);
    ok(res, { deleted: true });
  } catch (err) {
    handleError(res, err);
  }
});

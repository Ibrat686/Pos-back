import type { FastifyPluginAsync } from 'fastify';
import { successBody, errorBody, aiChatBodySchema, AIBudgetExceededError } from '@pos/shared';
import type { RequestUser } from '@pos/shared';
import { ClaudeService } from '../services/claudeService';
import { BudgetService } from '../services/budgetService';
import { AuditService } from '../services/auditService';
import { SessionService } from '../services/sessionService';

declare module 'fastify' {
  interface FastifyRequest { user: RequestUser; }
}

const claude = new ClaudeService();
const budget = new BudgetService();
const audit = new AuditService();
const sessions = new SessionService();

const errorResponse = {
  type: 'object' as const,
  properties: {
    success: { type: 'boolean' as const },
    error: { type: 'string' as const },
    code: { type: 'string' as const },
  },
};

const chatBody = {
  type: 'object' as const,
  required: ['message'] as const,
  properties: {
    message: { type: 'string' as const, description: 'User message to the AI assistant' },
    sessionId: { type: 'string' as const, description: 'Continue an existing session' },
    mode: {
      type: 'string' as const,
      enum: ['analytics', 'inventory', 'cashier', 'admin'] as const,
      description: 'AI operating mode',
    },
    contextScopes: {
      type: 'array' as const,
      items: { type: 'string' as const },
      description: 'Data scopes to pull into context (e.g. ["inventory", "sales"])',
    },
  },
};

const chatRoutes: FastifyPluginAsync = async fastify => {
  // POST /ai/chat
  fastify.post(
    '/',
    {
      schema: {
        tags: ['AI Chat'],
        summary: 'Send a message to the AI assistant',
        description: 'Tenant-isolated Claude AI chat. Budget is enforced per tenant per month.',
        headers: {
          type: 'object',
          properties: { 'x-tenant-id': { type: 'string' } },
        },
        body: chatBody,
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  sessionId: { type: 'string' },
                  message: { type: 'string' },
                  toolCalls: { type: 'array', items: { type: 'object', additionalProperties: true } },
                },
              },
            },
          },
          402: errorResponse,
          500: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        const { tenantId, sub: userId, role } = request.user;
        const body = aiChatBodySchema.parse(request.body);

        const withinBudget = await budget.check(tenantId);
        if (!withinBudget) throw new AIBudgetExceededError();

        const session = await sessions.getOrCreate(tenantId, userId, body.sessionId, body.mode);

        const result = await claude.chat({
          tenantId, userId, role, session,
          message: body.message, mode: body.mode, contextScopes: body.contextScopes,
        });

        await sessions.appendMessage(session.id, { role: 'user', content: body.message, createdAt: new Date() });
        await sessions.appendMessage(session.id, { role: 'assistant', content: result.content, toolCalls: result.toolCalls, createdAt: new Date() });
        await budget.record(tenantId, userId, session.id, result.usage);
        await audit.log({ tenantId, userId, sessionId: session.id, type: 'chat', inputTokens: result.usage.inputTokens, outputTokens: result.usage.outputTokens, success: true });

        return reply.status(200).send(successBody({ sessionId: session.id, message: result.content, toolCalls: result.toolCalls }));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // POST /ai/chat/stream — SSE
  fastify.post(
    '/stream',
    {
      schema: {
        tags: ['AI Chat'],
        summary: 'Stream AI response via Server-Sent Events (SSE)',
        description: 'Returns a text/event-stream. Each chunk is `data: {"chunk":"..."}\\n\\n`. Final message is `data: {"done":true,"sessionId":"..."}\\n\\n`.',
        body: chatBody,
        response: {
          200: { type: 'string', description: 'SSE stream' },
          402: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        const { tenantId, sub: userId, role } = request.user;
        const body = aiChatBodySchema.parse(request.body);

        const withinBudget = await budget.check(tenantId);
        if (!withinBudget) throw new AIBudgetExceededError();

        const session = await sessions.getOrCreate(tenantId, userId, body.sessionId, body.mode);

        reply.raw.setHeader('Content-Type', 'text/event-stream');
        reply.raw.setHeader('Cache-Control', 'no-cache');
        reply.raw.setHeader('Connection', 'keep-alive');
        reply.hijack();

        await claude.chatStream({
          tenantId, userId, role, session,
          message: body.message, mode: body.mode, contextScopes: body.contextScopes,
          onChunk: chunk => reply.raw.write(`data: ${JSON.stringify({ chunk })}\n\n`),
          onDone: async result => {
            await sessions.appendMessage(session.id, { role: 'user', content: body.message, createdAt: new Date() });
            await sessions.appendMessage(session.id, { role: 'assistant', content: result.content, toolCalls: result.toolCalls, createdAt: new Date() });
            await budget.record(tenantId, userId, session.id, result.usage);
            await audit.log({ tenantId, userId, sessionId: session.id, type: 'chat', inputTokens: result.usage.inputTokens, outputTokens: result.usage.outputTokens, success: true });
            reply.raw.write(`data: ${JSON.stringify({ done: true, sessionId: session.id })}\n\n`);
            reply.raw.end();
          },
        });
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // GET /ai/chat/sessions
  fastify.get(
    '/sessions',
    {
      schema: {
        tags: ['AI Chat'],
        summary: 'List chat sessions for the current user',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'array', items: { type: 'object', additionalProperties: true } },
            },
          },
        },
      },
    },
    async (request, reply) => {
      try {
        const { tenantId, sub: userId } = request.user;
        const list = await sessions.list(tenantId, userId);
        return reply.status(200).send(successBody(list));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // DELETE /ai/chat/sessions/:id
  fastify.delete(
    '/sessions/:id',
    {
      schema: {
        tags: ['AI Chat'],
        summary: 'Delete a chat session',
        params: {
          type: 'object',
          properties: { id: { type: 'string' } },
          required: ['id'],
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'object', properties: { deleted: { type: 'boolean' } } },
            },
          },
          404: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        const { tenantId, sub: userId } = request.user;
        const { id } = request.params as { id: string };
        await sessions.delete(tenantId, userId, id);
        return reply.status(200).send(successBody({ deleted: true }));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );
};

export default chatRoutes;

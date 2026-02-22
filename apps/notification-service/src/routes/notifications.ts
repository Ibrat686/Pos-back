import type { FastifyPluginAsync } from 'fastify';
import { successBody, errorBody } from '@pos/shared';

const errorResponse = {
  type: 'object' as const,
  properties: {
    success: { type: 'boolean' as const },
    error: { type: 'string' as const },
    code: { type: 'string' as const },
  },
};

const INTERNAL_KEY = process.env.INTERNAL_API_KEY ?? '';

const notificationsRoutes: FastifyPluginAsync = async fastify => {
  // POST /notifications/internal/tools — AI orchestrator calls this
  fastify.post(
    '/internal/tools',
    {
      schema: {
        tags: ['Notifications (Internal)'],
        summary: 'Dispatch notification tool — called by AI orchestrator',
        security: [{ internalKey: [] }],
        headers: {
          type: 'object',
          properties: {
            'x-internal-api-key': { type: 'string' },
            'x-tenant-id': { type: 'string' },
          },
        },
        body: {
          type: 'object',
          required: ['toolName', 'params'],
          properties: {
            toolName: { type: 'string'},
            params: { type: 'object' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'object', additionalProperties: true },
            },
          },
          403: errorResponse,
          400: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        if (request.headers['x-internal-api-key'] !== INTERNAL_KEY) {
          return reply
            .status(403)
            .send({ success: false, error: 'Forbidden', code: 'FORBIDDEN' });
        }
        const { toolName, params } = request.body as { toolName: string; params: unknown };
        const tenantId = request.headers['x-tenant-id'] as string;

        if (toolName === 'send_telegram_summary') {
          return reply.status(200).send(
            successBody({
              toolName,
              tenantId,
              params,
              sent: false,
              message: 'TODO: Telegram integration',
            }),
          );
        }

        return reply
          .status(400)
          .send({ success: false, error: `Unknown tool: ${toolName}`, code: 'UNKNOWN_TOOL' });
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // POST /notifications/send — manual send (internal/admin)
  fastify.post(
    '/send',
    {
      schema: {
        tags: ['Notifications (Internal)'],
        summary: 'Send notification manually (internal/admin)',
        security: [{ internalKey: [] }],
        headers: {
          type: 'object',
          properties: {
            'x-internal-api-key': { type: 'string' },
          },
        },
        body: {
          type: 'object',
          required: ['channel', 'message', 'tenantId'],
          properties: {
            channel: { type: 'string', enum: ['telegram', 'email'] },
            message: { type: 'string' },
            tenantId: { type: 'string' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  queued: { type: 'boolean' },
                  channel: { type: 'string' },
                  tenantId: { type: 'string' },
                  message: { type: 'string' },
                },
              },
            },
          },
          403: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        if (request.headers['x-internal-api-key'] !== INTERNAL_KEY) {
          return reply
            .status(403)
            .send({ success: false, error: 'Forbidden', code: 'FORBIDDEN' });
        }
        const { channel, message, tenantId } = request.body as {
          channel: 'telegram' | 'email';
          message: string;
          tenantId: string;
        };
        // TODO: implement actual send
        return reply.status(200).send(successBody({ queued: true, channel, tenantId, message }));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );
};

export default notificationsRoutes;

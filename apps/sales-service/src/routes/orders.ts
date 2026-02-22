import type { FastifyPluginAsync } from 'fastify';
import { successBody, errorBody } from '@pos/shared';
import * as orderService from '../services/orderService';

const errorResponse = {
  type: 'object' as const,
  properties: {
    success: { type: 'boolean' as const },
    error: { type: 'string' as const },
    code: { type: 'string' as const },
  },
};

const ordersRoutes: FastifyPluginAsync = async fastify => {
  // POST /orders — create + pay order atomically
  fastify.post(
    '/',
    {
      schema: {
        tags: ['Orders'],
        summary: 'Create and pay an order atomically',
        description: 'Requires idempotency-key header to prevent duplicate submissions.',
        headers: {
          type: 'object',
          required: ['idempotency-key'],
          properties: {
            'idempotency-key': { type: 'string', description: 'Unique key to prevent duplicate orders' },
            'x-tenant-id': { type: 'string' },
          },
        },
        body: {
          type: 'object',
          required: ['branchId', 'items', 'paymentMethod'],
          properties: {
            branchId: { type: 'string' },
            shiftId: { type: 'string' },
            registerId: { type: 'string' },
            items: {
              type: 'array',
              items: {
                type: 'object',
                required: ['productId', 'sku', 'name', 'qty', 'unitPrice'],
                properties: {
                  productId: { type: 'string' },
                  sku: { type: 'string' },
                  name: { type: 'string' },
                  qty: { type: 'number', minimum: 1 },
                  unitPrice: { type: 'number', minimum: 0 },
                  discount: { type: 'number', minimum: 0 },
                  taxRate: { type: 'number', minimum: 0, maximum: 1 },
                },
              },
            },
            paymentMethod: { type: 'string', enum: ['cash', 'card', 'transfer', 'mixed'] },
            paymentSplits: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  method: { type: 'string', enum: ['cash', 'card', 'transfer'] },
                  amount: { type: 'number' },
                },
              },
            },
            note: { type: 'string' },
          },
        },
        response: {
          201: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'object', additionalProperties: true },
            },
          },
          422: errorResponse,
          500: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        const user = request.user;
        const idempotencyKey = request.headers['idempotency-key'] as string | undefined;
        if (!idempotencyKey) {
          return reply.status(422).send({
            success: false,
            error: 'idempotency-key header required',
            code: 'VALIDATION_ERROR',
          });
        }

        const body = request.body as {
          branchId: string;
          shiftId?: string;
          registerId?: string;
          items: Array<{
            productId: string;
            sku: string;
            name: string;
            qty: number;
            unitPrice: number;
            discount?: number;
            taxRate?: number;
          }>;
          paymentMethod: 'cash' | 'card' | 'transfer' | 'mixed';
          paymentSplits?: Array<{ method: 'cash' | 'card' | 'transfer'; amount: number }>;
          note?: string;
        };

        const order = await orderService.createOrder({
          tenantId: user.tenantId,
          branchId: body.branchId,
          registerId: body.registerId,
          shiftId: body.shiftId,
          cashierId: user.sub,
          items: body.items,
          paymentMethod: body.paymentMethod,
          paymentSplits: body.paymentSplits,
          note: body.note,
          idempotencyKey,
        });

        return reply.status(201).send(successBody(order));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // GET /orders
  fastify.get(
    '/',
    {
      schema: {
        tags: ['Orders'],
        summary: 'List orders with optional filters',
        headers: {
          type: 'object',
          properties: { 'x-tenant-id': { type: 'string' } },
        },
        querystring: {
          type: 'object',
          properties: {
            branchId: { type: 'string' },
            shiftId: { type: 'string' },
            cashierId: { type: 'string' },
            status: { type: 'string', enum: ['paid', 'refunded', 'cancelled'] },
            page: { type: 'string' },
            limit: { type: 'string' },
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
        },
      },
    },
    async (request, reply) => {
      try {
        const q = request.query as {
          branchId?: string;
          shiftId?: string;
          cashierId?: string;
          status?: string;
          page?: string;
          limit?: string;
        };
        const result = await orderService.listOrders({
          tenantId: request.user.tenantId,
          branchId: q.branchId,
          shiftId: q.shiftId,
          cashierId: q.cashierId,
          status: q.status,
          page: q.page ? parseInt(q.page) : undefined,
          limit: q.limit ? parseInt(q.limit) : undefined,
        });
        return reply.status(200).send(successBody(result));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // GET /orders/:orderId
  fastify.get<{ Params: { orderId: string } }>(
    '/:orderId',
    {
      schema: {
        tags: ['Orders'],
        summary: 'Get order by ID',
        params: {
          type: 'object',
          properties: { orderId: { type: 'string' } },
          required: ['orderId'],
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'object', additionalProperties: true },
            },
          },
          404: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        const order = await orderService.getOrder(request.params.orderId, request.user.tenantId);
        return reply.status(200).send(successBody(order));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // POST /orders/:orderId/refund
  fastify.post<{ Params: { orderId: string } }>(
    '/:orderId/refund',
    {
      schema: {
        tags: ['Orders'],
        summary: 'Refund a paid order',
        description: 'Requires idempotency-key header.',
        params: {
          type: 'object',
          properties: { orderId: { type: 'string' } },
          required: ['orderId'],
        },
        headers: {
          type: 'object',
          required: ['idempotency-key'],
          properties: {
            'idempotency-key': { type: 'string' },
          },
        },
        body: {
          type: 'object',
          properties: {
            reason: { type: 'string' },
          },
        },
        response: {
          201: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: { type: 'object', additionalProperties: true },
            },
          },
          422: errorResponse,
          404: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        const idempotencyKey = request.headers['idempotency-key'] as string | undefined;
        if (!idempotencyKey) {
          return reply.status(422).send({
            success: false,
            error: 'idempotency-key header required',
            code: 'VALIDATION_ERROR',
          });
        }
        const body = request.body as { reason?: string };
        const refund = await orderService.refundOrder({
          orderId: request.params.orderId,
          tenantId: request.user.tenantId,
          cashierId: request.user.sub,
          reason: body.reason,
          idempotencyKey,
        });
        return reply.status(201).send(successBody(refund));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );
};

export default ordersRoutes;

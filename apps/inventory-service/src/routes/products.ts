import type { FastifyPluginAsync } from 'fastify';
import { createProductSchema } from '@pos/shared';
import { successBody, errorBody } from '@pos/shared';
import * as productService from '../services/productService';

const errorResponse = {
  type: 'object' as const,
  properties: {
    success: { type: 'boolean' as const },
    error: { type: 'string' as const },
    code: { type: 'string' as const },
  },
};

const productsRoutes: FastifyPluginAsync = async fastify => {
  // POST /products
  fastify.post(
    '/',
    {
      schema: {
        tags: ['Products'],
        summary: 'Create a new product',
        headers: {
          type: 'object',
          properties: { 'x-tenant-id': { type: 'string' } },
        },
        body: {
          type: 'object',
          required: ['name', 'sku', 'price'],
          properties: {
            name: { type: 'string' },
            sku: { type: 'string' },
            barcode: { type: 'string' },
            categoryId: { type: 'string' },
            price: { type: 'number', minimum: 0 },
            costPrice: { type: 'number', minimum: 0 },
            taxRate: { type: 'number', minimum: 0, maximum: 1 },
            unit: { type: 'string' },
            reorderPoint: { type: 'number' },
            reorderQty: { type: 'number' },
            isActive: { type: 'boolean' },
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
        },
      },
    },
    async (request, reply) => {
      try {
        const body = createProductSchema.parse(request.body);
        const product = await productService.createProduct({
          tenantId: request.user.tenantId,
          ...body,
        });
        return reply.status(201).send(successBody(product));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // GET /products
  fastify.get(
    '/',
    {
      schema: {
        tags: ['Products'],
        summary: 'List products with optional filters',
        headers: {
          type: 'object',
          properties: { 'x-tenant-id': { type: 'string' } },
        },
        querystring: {
          type: 'object',
          properties: {
            categoryId: { type: 'string' },
            search: { type: 'string' },
            isActive: { type: 'string', enum: ['true', 'false'] },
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
          categoryId?: string;
          search?: string;
          isActive?: string;
          page?: string;
          limit?: string;
        };
        const result = await productService.listProducts({
          tenantId: request.user.tenantId,
          categoryId: q.categoryId,
          search: q.search,
          isActive: q.isActive !== undefined ? q.isActive === 'true' : undefined,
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

  // GET /products/:productId
  fastify.get<{ Params: { productId: string } }>(
    '/:productId',
    {
      schema: {
        tags: ['Products'],
        summary: 'Get product by ID',
        params: {
          type: 'object',
          properties: { productId: { type: 'string' } },
          required: ['productId'],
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
        const product = await productService.getProduct(
          request.params.productId,
          request.user.tenantId,
        );
        return reply.status(200).send(successBody(product));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );

  // PATCH /products/:productId
  fastify.patch<{ Params: { productId: string } }>(
    '/:productId',
    {
      schema: {
        tags: ['Products'],
        summary: 'Update product fields',
        params: {
          type: 'object',
          properties: { productId: { type: 'string' } },
          required: ['productId'],
        },
        body: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            price: { type: 'number', minimum: 0 },
            costPrice: { type: 'number', minimum: 0 },
            taxRate: { type: 'number', minimum: 0, maximum: 1 },
            isActive: { type: 'boolean' },
            reorderPoint: { type: 'number' },
            reorderQty: { type: 'number' },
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
          404: errorResponse,
          422: errorResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        const body = request.body as {
          name?: string;
          price?: number;
          costPrice?: number;
          taxRate?: number;
          isActive?: boolean;
          reorderPoint?: number;
          reorderQty?: number;
        };
        const product = await productService.updateProduct(
          request.params.productId,
          request.user.tenantId,
          body,
        );
        return reply.status(200).send(successBody(product));
      } catch (err) {
        const { statusCode, body } = errorBody(err);
        return reply.status(statusCode).send(body);
      }
    },
  );
};

export default productsRoutes;

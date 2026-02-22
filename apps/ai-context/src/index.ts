import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import express from 'express';
import swaggerUi from 'swagger-ui-express';
import swaggerJsdoc from 'swagger-jsdoc';
const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.0',
    info: { title: 'ai-context API', version: '1.0.0' },
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        tenantHeader: { type: 'apiKey', in: 'header', name: 'x-tenant-id' },
      },
    },
  },
  apis: ['./src/routes/*.ts'],
});

import mongoose from 'mongoose';
import { createLogger } from '@pos/observability';
import { contextRouter } from './routes/context';

const logger = createLogger({ service: 'ai-context' });
const app = express();
const PORT = process.env.PORT_AI_CONTEXT ?? 3011;
const INTERNAL_SECRET = process.env.INTERNAL_API_SECRET ?? '';

app.use(express.json());
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use((req, res, next) => {
  const secret = req.headers['x-internal-secret'];
  if (req.path.startsWith('/docs') || req.path.startsWith('/health')) { next(); return; }
  if (secret !== INTERNAL_SECRET) {
    res.status(403).json({ success: false, error: 'Forbidden' });
    return;
  }
  next();
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'ai-context', ts: new Date() });
});

app.use('/internal/context', contextRouter);

async function start() {
  const mongoUri = process.env.MONGODB_URI ?? 'mongodb://localhost:27017/pos_ai';
  console.log('Connecting to MongoDB:', mongoUri.substring(0, 30) + '...');
  await mongoose.connect(mongoUri);
  logger.info('MongoDB connected (ai-context)');
  app.listen(PORT, () => logger.info(`ai-context started on port ${PORT}`));
}

start().catch(err => { 
  console.error('REAL ERROR:', err.message);
  console.error('STACK:', err.stack);
  process.exit(1); 
});

import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import express from 'express';
import swaggerUi from 'swagger-ui-express';
import swaggerJsdoc from 'swagger-jsdoc';
const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.0',
    info: { title: 'ai-orchestrator API', version: '1.0.0' },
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
import { handleError } from '@pos/shared';
import { chatRouter } from './routes/chat';
import { jobsRouter } from './routes/jobs';
import { usageRouter } from './routes/usage';
import { auditRouter } from './routes/audit';

const logger = createLogger({ service: 'ai-orchestrator' });
const app = express();
const PORT = process.env.AI_ORCHESTRATOR_PORT ?? 3010;

app.use(express.json());
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'ai-orchestrator', ts: new Date() });
});

app.use('/api/v1/ai/chat', chatRouter);
app.use('/api/v1/ai/jobs', jobsRouter);
app.use('/api/v1/ai/usage', usageRouter);
app.use('/api/v1/ai/audit', auditRouter);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  handleError(res, err);
});

async function start() {
  const mongoUri = process.env.MONGODB_URI ?? 'mongodb://localhost:27017/pos_ai';
  console.log('Connecting to MongoDB:', mongoUri.substring(0, 30) + '...');
  await mongoose.connect(mongoUri);
  logger.info('MongoDB connected (ai-orchestrator)');
  app.listen(PORT, () => logger.info(`ai-orchestrator started on port ${PORT}`));
}

start().catch(err => { 
  console.error('REAL ERROR:', err.message);
  console.error('STACK:', err.stack);
  process.exit(1); 
});

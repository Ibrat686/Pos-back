import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import mongoose from 'mongoose';
import { createLogger } from '@pos/observability';
import { JobWorker } from './workers/jobWorker';

const logger = createLogger({ service: 'ai-worker' });

async function start() {
  const mongoUri = process.env.MONGODB_URI ?? 'mongodb://localhost:27017/pos_ai';
  console.log('Connecting to:', mongoUri);
  await mongoose.connect(mongoUri);
  logger.info('MongoDB connected (ai-worker)');
  const worker = new JobWorker();
  await worker.start();
  logger.info('ai-worker started — polling for jobs');
}

start().catch(err => { 
  console.error('Failed to start ai-worker:', err.message);
  process.exit(1); 
});

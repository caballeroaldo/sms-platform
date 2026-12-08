/**
 * SMS Platform - Express App Factory
 *
 * Builds and exports the Express application WITHOUT starting the server
 * (no app.listen) and WITHOUT importing the BullMQ worker. This separation
 * lets the integration tests drive the app over HTTP via supertest without
 * binding a port or spawning the worker/poller (which need Redis + would
 * race the assertions).
 *
 * Runtime startup (worker import, banner, listen) lives in src/index.ts.
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import config from './config/index.js';
import routes from './routes/index.js';
import prisma from './prisma/client.js';
import { Redis } from 'ioredis';
import { requestLogger, corsOptions, authenticate, authorize } from './middleware/index.js';
import { ApiResponse } from './types/index.js';

// Initialize Express app
const app = express();

// ===========================================
// MIDDLEWARE
// ===========================================

// Parse JSON bodies (with size limit for webhooks)
app.use(express.json({ limit: '10mb', verify: (req, _res, buffer) => { (req as Request).rawBody = buffer.toString('utf8'); } }));
app.use(express.urlencoded({ extended: true }));

// CORS (allow frontend origin)
app.use(cors(corsOptions));

// Request logging
app.use(requestLogger);

// ===========================================
// API ROUTES
// ===========================================

app.use('/api', routes);

// ===========================================
// HEALTH CHECK ENHANCEMENT
// ===========================================

app.get('/api/health/detailed', authenticate, authorize('ADMIN'), async (_req, res) => {
  const redis = new Redis(config.redisUrl, { lazyConnect: true, maxRetriesPerRequest: 0, connectTimeout: 1500, commandTimeout: 1500, retryStrategy: () => null });
  redis.on('error', () => {});
  try {
    const [database, queue] = await Promise.allSettled([prisma.$queryRaw`SELECT 1`, redis.connect().then(() => redis.ping())]);
    const healthy = database.status === 'fulfilled' && queue.status === 'fulfilled';
    res.status(healthy ? 200 : 503).json({ success: healthy, data: { status: healthy ? 'healthy' : 'unavailable', services: { database: database.status, redis: queue.status }, provider: config.smsProvider } });
  } finally { redis.disconnect(); }
});

// ===========================================
// ERROR HANDLING
// ===========================================

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'Route not found',
  } as ApiResponse);
});

// Global error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled error:', err);

  res.status(500).json({
    success: false,
    error: process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message,
  } as ApiResponse);
});

export default app;

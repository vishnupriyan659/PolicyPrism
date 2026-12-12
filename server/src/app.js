import express from 'express';
import cors from 'cors';
import apiRoutes from './routes/apiRoutes.js';
import { handleMcpHttpRequest } from './mcp/policyprismMcpServer.js';
import { errorHandler } from './middleware/errorHandler.js';
import { getEnvConfig } from './config/env.js';
import {
  createRateLimiter,
  securityHeaders
} from './middleware/securityMiddleware.js';

export function createApp() {
  const app = express();
  const env = getEnvConfig();

  app.use(securityHeaders);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.nodeEnv !== 'production') {
          return callback(null, true);
        }
        const devDefaults = ['http://localhost:5173', 'http://127.0.0.1:5173'];
        const allowed = new Set([...env.allowedOrigins, ...devDefaults]);
        if (allowed.has(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not permitted by PolicyPrism CORS policy.`));
      },
      credentials: true
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.all('/mcp', createRateLimiter({ windowMs: 60_000, maxRequests: 120, scope: 'mcp' }), handleMcpHttpRequest);
  app.use('/api', createRateLimiter({ windowMs: 60_000, maxRequests: 240, scope: 'api' }));
  app.use('/api', apiRoutes);

  app.use((req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: `Endpoint ${req.method} ${req.originalUrl} does not exist.`
      }
    });
  });

  app.use(errorHandler);
  return app;
}

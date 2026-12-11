import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { isMongoHealthy } from './config/mongo.js';
import { isQdrantHealthy } from './config/qdrant.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { resolveOrg } from './middleware/org.middleware.js';
import { globalRateLimiter } from './middleware/rateLimit.middleware.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { chatRouter } from './modules/chat/chat.routes.js';
import { orgAdminRouter, orgProfileRouter, orgsRouter } from './modules/orgs/orgs.routes.js';
import { ticketsRouter } from './modules/tickets/tickets.routes.js';
import { AppError } from './utils/errors.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (env.ALLOWED_ORIGINS_LIST.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, 'CSRF_ORIGIN_BLOCKED', `Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-guest-session-id', 'X-Requested-With'],
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));
  app.use(globalRateLimiter);

  app.get('/api/health', async (_req, res) => {
    const mongoUp = isMongoHealthy();
    const qdrantUp = await isQdrantHealthy();
    const status = mongoUp ? (qdrantUp ? 'ok' : 'degraded') : 'down';

    res.status(mongoUp ? 200 : 503).json({
      status,
      service: 'lensbot-server',
      mongo: mongoUp ? 'up' : 'down',
      qdrant: qdrantUp ? 'up' : 'down',
      uptimeSec: Math.round(process.uptime()),
      aiConfigured: Boolean(env.GROQ_API_KEY || env.OPENROUTER_API_KEY),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/orgs', orgsRouter);

  const orgRouter = Router({ mergeParams: true });
  orgRouter.use(resolveOrg);
  orgRouter.use('/chat', chatRouter);
  orgRouter.use('/tickets', ticketsRouter);
  orgRouter.use('/admin', orgAdminRouter, adminRouter);
  orgRouter.use('/', orgProfileRouter);
  app.use('/api/o/:orgSlug', orgRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

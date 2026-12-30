import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import * as Sentry from '@sentry/node';
import { attachRequestId, idempotencyMiddleware } from './middleware/security';
import authRoutes from './routes/auth.routes';
import publicRoutes from './routes/public.routes';
import collegesRoutes from './routes/colleges.routes';
import playersTeamsRoutes from './routes/players-teams.routes';
import tournamentsMatchesRoutes from './routes/tournaments-matches.routes';
import superAdminRoutes from './routes/super-admin.routes';
import playerPortalRoutes from './routes/player-portal.routes';
import mediaRoutes from './routes/media.routes';
import webhookRoutes from './webhooks/webhook.routes';
import { authenticate } from './middleware/auth';
import { prisma } from './lib/prisma';

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
    tracesSampleRate: 0.2,
  });
}

export function createApp() {
  const app = express();

  const allowedOrigins = (process.env.FRONTEND_URL || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use(attachRequestId);
  app.use(helmet());
  app.use(
    cors({
      origin:
        allowedOrigins.length === 0
          ? undefined
          : allowedOrigins.length === 1
            ? allowedOrigins[0]
            : allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '4mb' }));
  if (typeof (globalThis as any).WebSocketPair === 'undefined') {
    app.use(morgan(process.env.NODE_ENV === 'test' ? 'tiny' : 'dev'));
  }
  app.use(
    '/api/v1',
    rateLimit({
      windowMs: 60 * 1000,
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
    }),
    idempotencyMiddleware
  );

  app.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return res.json({
        status: 'ok',
        service: 'gw-backend',
        region: process.env.S3_REGION || 'ap-south-1',
        redis: Boolean(process.env.REDIS_URL),
      });
    } catch (err) {
      return res.status(503).json({ status: 'degraded', error: String(err) });
    }
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/public', publicRoutes);
  app.use('/api/v1/colleges', collegesRoutes);
  app.use('/api/v1', playersTeamsRoutes);
  app.use('/api/v1', tournamentsMatchesRoutes);
  app.use('/api/v1/super-admin', superAdminRoutes);
  app.use('/api/v1/player', playerPortalRoutes);
  app.use('/api/v1/media', mediaRoutes);
  app.use('/api/v1/admin', webhookRoutes);

  app.get('/api/v1/notifications', authenticate, async (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 30)));
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: req.user!.id },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
      prisma.notification.count({
        where: { userId: req.user!.id, readAt: null },
      }),
    ]);
    return res.json({ notifications, unreadCount });
  });

  app.post('/api/v1/notifications/read-all', authenticate, async (req, res) => {
    const result = await prisma.notification.updateMany({
      where: { userId: req.user!.id, readAt: null },
      data: { readAt: new Date() },
    });
    return res.json({ ok: true, updatedCount: result.count });
  });

  app.post('/api/v1/notifications/:id/read', authenticate, async (req, res) => {
    await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user!.id },
      data: { readAt: new Date() },
    });
    return res.json({ ok: true });
  });

  app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(`[Backend Error] requestId=${req.requestId || 'n/a'}`, err);
    if (process.env.SENTRY_DSN) {
      Sentry.captureException(err);
    }
    const status = err.status || 500;
    return res.status(status).json({
      error: err.message || 'Internal server error',
      code: err.code || (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
      requestId: req.requestId || null,
      retryable: status >= 500,
    });
  });

  return app;
}

const app = createApp();
export default app;

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import * as Sentry from '@sentry/node';
import authRoutes from './routes/auth.routes';
import publicRoutes from './routes/public.routes';
import collegesRoutes from './routes/colleges.routes';
import playersTeamsRoutes from './routes/players-teams.routes';
import tournamentsMatchesRoutes from './routes/tournaments-matches.routes';
import superAdminRoutes from './routes/super-admin.routes';
import playerPortalRoutes from './routes/player-portal.routes';
import mediaRoutes from './routes/media.routes';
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
  app.use(morgan(process.env.NODE_ENV === 'test' ? 'tiny' : 'dev'));

  app.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return res.json({ status: 'ok', service: 'gw-backend', region: process.env.S3_REGION || 'ap-south-1' });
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

  app.get('/api/v1/notifications', authenticate, async (req, res) => {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return res.json({ notifications });
  });

  app.post('/api/v1/notifications/:id/read', authenticate, async (req, res) => {
    await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user!.id },
      data: { readAt: new Date() },
    });
    return res.json({ ok: true });
  });

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[Backend Error]', err);
    if (process.env.SENTRY_DSN) {
      Sentry.captureException(err);
    }
    return res.status(err.status || 500).json({
      error: err.message || 'Internal server error',
    });
  });

  return app;
}

const app = createApp();
export default app;

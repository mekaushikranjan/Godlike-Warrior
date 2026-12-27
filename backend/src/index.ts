import 'dotenv/config';
import http from 'http';
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { ensureRedisConnected, getSharedRedisClient } from './lib/cache';
import { initNotificationQueue } from './services/notifications.service';
import { closeSocketAdapters, initializeSocketServer } from './realtime/socket-manager';
import { closeWebhookQueue, initWebhookQueue, startWebhookRetryPoller, stopWebhookRetryPoller } from './webhooks/webhook-delivery.service';
import { startOutboxProcessor, stopOutboxProcessor } from './events/event-processor';
import { expireElapsedCollegeAdmins } from './services/college-tenure.service';

const PORT = Number(process.env.PORT || 4000);
const app = createApp();
const server = http.createServer(app);

initializeSocketServer(server);

async function startServer() {
  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
    console.log('[gw-backend] PostgreSQL (Neon) connected');
  } catch (err: any) {
    console.error('[gw-backend] FATAL: PostgreSQL connection failed:', err?.message || err);
    process.exit(1);
  }

  const redisOk = await ensureRedisConnected();
  if (redisOk) {
    console.log('[gw-backend] Upstash Redis connected (PONG)');
  } else if (process.env.REDIS_URL) {
    console.warn('[gw-backend] Upstash Redis unreachable — running with DB fallback');
  } else {
    console.log('[gw-backend] REDIS_URL not set — running without Redis cache');
  }

  initNotificationQueue();
  initWebhookQueue();
  startWebhookRetryPoller();
  startOutboxProcessor();
  expireElapsedCollegeAdmins().catch(() => {});
  setInterval(() => {
    expireElapsedCollegeAdmins().catch(() => {});
  }, 60 * 60 * 1000);

  console.log(
    `[gw-backend] Storage: ${(process.env.STORAGE_PROVIDER || 'local').toUpperCase()} | Email: ${
      process.env.RESEND_API_KEY ? 'Resend' : 'Dev Console'
    }`
  );

  server.listen(PORT, () => {
    console.log(`[gw-backend] API + Socket.IO server listening on port ${PORT}`);
  });
}

async function shutdown(signal: string) {
  console.log(`[gw-backend] Received ${signal}, shutting down gracefully...`);
  stopOutboxProcessor();
  stopWebhookRetryPoller();
  server.close(async () => {
    await closeWebhookQueue().catch(() => {});
    await closeSocketAdapters().catch(() => {});
    await prisma.$disconnect().catch(() => {});
    const redis = getSharedRedisClient();
    if (redis) await redis.quit().catch(() => {});
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();

import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import type { Prisma } from '@prisma/client';
import * as Sentry from '@sentry/node';
import { prisma } from '../lib/prisma';
import { decryptText } from '../lib/crypto';
import type { DomainEventEnvelope } from '../events/event-types';
import { EVENT_REGISTRY, sanitizeEventPayload } from '../events/event-registry';
import { signWebhookPayload } from './webhook-signature.service';
import { validateWebhookDestinationUrl } from './webhook-security.service';
import { buildDiscordEmbedPayload, isDiscordWebhookUrl } from './discord.service';

// Retry schedule: immediate (0), 30s, 2m, 10m, 30m, 2h
const RETRY_DELAYS_MS = [30_000, 120_000, 600_000, 1_800_000, 7_200_000];
const MAX_DELIVERY_ATTEMPTS = 6;

let webhookQueue: Queue | null = null;
let webhookWorker: Worker | null = null;
let queueConnection: IORedis | null = null;

export function initWebhookQueue() {
  if (!process.env.REDIS_URL || process.env.ENABLE_BULLMQ !== 'true') {
    return;
  }
  try {
    queueConnection = new IORedis(process.env.REDIS_URL, { maxRetriesPerRequest: null });
    webhookQueue = new Queue('webhooks', { connection: queueConnection as any });
    if (!webhookWorker) {
      webhookWorker = new Worker(
        'webhooks',
        async (job) => {
          const { deliveryId } = job.data as { deliveryId: string };
          await deliverWebhookAttempt(deliveryId);
        },
        {
          connection: queueConnection as any,
          concurrency: Number(process.env.WEBHOOK_WORKER_CONCURRENCY || 5),
        }
      );
      webhookWorker.on('failed', (job, err) => {
        Sentry.captureException(err, { extra: { jobId: job?.id, queue: 'webhooks' } });
      });
    }
  } catch (err) {
    console.warn('[gw-webhooks] BullMQ unavailable; using direct async delivery:', err);
  }
}

export async function closeWebhookQueue() {
  await webhookWorker?.close().catch(() => {});
  await webhookQueue?.close().catch(() => {});
  await queueConnection?.quit().catch(() => {});
}

export async function getWebhookQueueMetrics() {
  if (!webhookQueue) {
    return { enabled: false, active: 0, waiting: 0, delayed: 0, failed: 0 };
  }
  const counts = await webhookQueue.getJobCounts('active', 'waiting', 'delayed', 'failed');
  return {
    enabled: true,
    active: counts.active ?? 0,
    waiting: counts.waiting ?? 0,
    delayed: counts.delayed ?? 0,
    failed: counts.failed ?? 0,
  };
}

export async function scheduleDeliveryJob(deliveryId: string, delayMs = 0) {
  if (webhookQueue) {
    await webhookQueue.add(
      'deliver',
      { deliveryId },
      {
        jobId: `${deliveryId}-${Date.now()}`,
        delay: delayMs,
        removeOnComplete: 500,
        removeOnFail: 1000,
      }
    );
  } else if (delayMs === 0) {
    setImmediate(() => {
      deliverWebhookAttempt(deliveryId).catch((err) =>
        console.error('[gw-webhooks] async delivery error:', err?.message || err)
      );
    });
  }
  // When BullMQ is disabled and delayMs > 0, nextRetryAt is persisted in PostgreSQL
  // and picked up reliably by startWebhookRetryPoller().
}

let retryPoller: NodeJS.Timeout | null = null;
let pollingRetries = false;

export async function processDueWebhookRetries() {
  if (pollingRetries) return;
  pollingRetries = true;
  try {
    const due = await prisma.webhookDelivery.findMany({
      where: {
        status: 'RETRYING',
        nextRetryAt: { lte: new Date() },
      },
      orderBy: { nextRetryAt: 'asc' },
      take: 20,
      select: { id: true },
    });
    for (const d of due) {
      const claimed = await prisma.webhookDelivery.updateMany({
        where: { id: d.id, status: 'RETRYING' },
        data: { status: 'PENDING' },
      });
      if (claimed.count > 0) {
        await scheduleDeliveryJob(d.id, 0);
      }
    }
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('[gw-webhooks] retry poller error:', (err as any)?.message || err);
    }
  } finally {
    pollingRetries = false;
  }
}

export function startWebhookRetryPoller(intervalMs = 15000) {
  if (retryPoller) return;
  retryPoller = setInterval(() => {
    processDueWebhookRetries().catch(() => {});
  }, intervalMs);
}

export function stopWebhookRetryPoller() {
  if (retryPoller) {
    clearInterval(retryPoller);
    retryPoller = null;
  }
}

export async function enqueueWebhookDeliveriesForEvent(event: DomainEventEnvelope) {
  const def = EVENT_REGISTRY[event.type];
  if (!def) return;

  const eventData = (event.data || {}) as Record<string, any>;
  const collegeId = eventData.collegeId ? String(eventData.collegeId) : null;

  const allActiveEndpoints = await prisma.webhookEndpoint.findMany({
    where: {
      isActive: true,
    },
  });

  const endpoints = allActiveEndpoints.filter(
    (ep) => Array.isArray(ep.events) && ep.events.includes(event.type)
  );

  const authorizedEndpoints = endpoints.filter((ep) => {
    if (ep.scope === 'COLLEGE') {
      return Boolean(collegeId && ep.collegeId === collegeId);
    }
    return true;
  });

  if (authorizedEndpoints.length === 0) return;

  const savedEvent = await prisma.webhookEvent.upsert({
    where: { id: event.id },
    update: {},
    create: {
      id: event.id,
      eventType: event.type,
      eventVersion: event.version,
      entityType: event.entityType,
      entityId: event.entityId,
      correlationId: event.correlationId,
      payload: sanitizeEventPayload(event.data) as Prisma.InputJsonValue,
    },
  });

  for (const ep of authorizedEndpoints) {
    const existing = await prisma.webhookDelivery.findUnique({
      where: { eventId_endpointId: { eventId: savedEvent.id, endpointId: ep.id } },
    });
    if (existing) continue;

    const delivery = await prisma.webhookDelivery.create({
      data: {
        eventId: savedEvent.id,
        endpointId: ep.id,
        secretVersion: ep.secretVersion,
        status: 'PENDING',
      },
    });
    await scheduleDeliveryJob(delivery.id, 0);
  }
}

export async function deliverWebhookAttempt(deliveryId: string) {
  const delivery = await prisma.webhookDelivery.findUnique({
    where: { id: deliveryId },
    include: { event: true, endpoint: true },
  });
  if (!delivery || !delivery.endpoint.isActive || delivery.status === 'CANCELLED' || delivery.status === 'DELIVERED') {
    return;
  }

  await prisma.webhookDelivery.update({
    where: { id: delivery.id },
    data: { status: 'PROCESSING' },
  });

  const attemptNo = delivery.attempts + 1;
  const startMs = Date.now();

  const urlCheck = await validateWebhookDestinationUrl(delivery.endpoint.url);
  if (!urlCheck.valid || !urlCheck.url) {
    await prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: 'FAILED',
        attempts: attemptNo,
        lastError: urlCheck.error || 'Blocked destination URL',
      },
    });
    return;
  }

  const envelope: DomainEventEnvelope = {
    id: delivery.event.id,
    type: delivery.event.eventType as any,
    version: delivery.event.eventVersion,
    occurredAt: delivery.event.createdAt.toISOString(),
    source: 'godlike-warriors',
    correlationId: delivery.event.correlationId,
    entityType: delivery.event.entityType,
    entityId: delivery.event.entityId,
    data: (delivery.event.payload as Record<string, unknown>) || {},
  };

  const isDiscord =
    delivery.endpoint.scope === 'DISCORD' || isDiscordWebhookUrl(delivery.endpoint.url);
  const rawBody = JSON.stringify(isDiscord ? buildDiscordEmbedPayload(envelope) : envelope);

  const timestampSec = Math.floor(Date.now() / 1000);
  const secret = decryptText(delivery.endpoint.encryptedSecret);
  const signature = signWebhookPayload(secret, timestampSec, rawBody);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(urlCheck.url.toString(), {
      method: 'POST',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'GodLikeWarriors-Webhooks/1.0',
        'X-GodLike-Event': envelope.type,
        'X-GodLike-Event-Id': envelope.id,
        'X-GodLike-Delivery-Id': delivery.id,
        'X-GodLike-Timestamp': String(timestampSec),
        'X-GodLike-Signature': signature,
      },
      body: rawBody,
    });
    clearTimeout(timeout);

    const latencyMs = Date.now() - startMs;
    const bodyText = await res.text().catch(() => '');
    const summary = bodyText.slice(0, 500);

    const history = Array.isArray(delivery.attemptHistory) ? [...(delivery.attemptHistory as any[])] : [];
    const entry = {
      attempt: attemptNo,
      statusCode: res.status,
      latencyMs,
      at: new Date().toISOString(),
    };
    history.push(entry);

    if (res.status >= 200 && res.status < 300) {
      await prisma.$transaction([
        prisma.webhookDelivery.update({
          where: { id: delivery.id },
          data: {
            status: 'DELIVERED',
            attempts: attemptNo,
            attemptHistory: history,
            responseCode: res.status,
            responseBodySummary: summary,
            latencyMs,
            lastError: null,
            deliveredAt: new Date(),
            nextRetryAt: null,
          },
        }),
        prisma.webhookEndpoint.update({
          where: { id: delivery.endpointId },
          data: { lastDeliveredAt: new Date(), isVerified: true },
        }),
      ]);
      return;
    }

    const retryableStatus = res.status === 408 || res.status === 429 || res.status >= 500;
    if (!retryableStatus || attemptNo >= MAX_DELIVERY_ATTEMPTS) {
      await prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: 'FAILED',
          attempts: attemptNo,
          responseCode: res.status,
          responseBodySummary: summary,
          latencyMs,
          lastError: `HTTP ${res.status}`,
          nextRetryAt: null,
        },
      });
      return;
    }

    const retryAfterSec = Number(res.headers.get('retry-after'));
    const baseDelay =
      Number.isFinite(retryAfterSec) && retryAfterSec > 0
        ? Math.min(retryAfterSec * 1000, 7_200_000)
        : RETRY_DELAYS_MS[Math.min(attemptNo - 1, RETRY_DELAYS_MS.length - 1)];
    const jitter = Math.floor(Math.random() * Math.min(5000, baseDelay * 0.15));
    const delayMs = baseDelay + jitter;

    await prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: 'RETRYING',
        attempts: attemptNo,
        responseCode: res.status,
        responseBodySummary: summary,
        latencyMs,
        lastError: `HTTP ${res.status} (retrying)`,
        nextRetryAt: new Date(Date.now() + delayMs),
      },
    });
    await scheduleDeliveryJob(delivery.id, delayMs);
  } catch (err: any) {
    clearTimeout(timeout);
    const latencyMs = Date.now() - startMs;
    const errMsg = err?.name === 'AbortError' ? 'Request timed out (8000ms)' : String(err?.message || err);

    if (attemptNo >= MAX_DELIVERY_ATTEMPTS) {
      await prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: 'FAILED',
          attempts: attemptNo,
          latencyMs,
          lastError: errMsg.slice(0, 500),
          nextRetryAt: null,
        },
      });
      return;
    }

    const baseDelay = RETRY_DELAYS_MS[Math.min(attemptNo - 1, RETRY_DELAYS_MS.length - 1)];
    const jitter = Math.floor(Math.random() * Math.min(5000, baseDelay * 0.15));
    const delayMs = baseDelay + jitter;

    await prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: 'RETRYING',
        attempts: attemptNo,
        latencyMs,
        lastError: errMsg.slice(0, 500),
        nextRetryAt: new Date(Date.now() + delayMs),
      },
    });
    await scheduleDeliveryJob(delivery.id, delayMs);
  }
}

export async function sendTestWebhook(endpointId: string) {
  const endpoint = await prisma.webhookEndpoint.findUnique({ where: { id: endpointId } });
  if (!endpoint) throw new Error('Webhook endpoint not found');

  const event = await prisma.webhookEvent.create({
    data: {
      eventType: 'webhook.test',
      eventVersion: 1,
      entityType: 'WebhookEndpoint',
      entityId: endpoint.id,
      payload: {
        message: 'Synthetic test event from GodLike Warriors',
        endpointName: endpoint.name,
        isTest: true,
      },
    },
  });

  const delivery = await prisma.webhookDelivery.create({
    data: {
      eventId: event.id,
      endpointId: endpoint.id,
      status: 'PENDING',
    },
  });

  await deliverWebhookAttempt(delivery.id);
  return prisma.webhookDelivery.findUnique({
    where: { id: delivery.id },
    include: { event: true },
  });
}

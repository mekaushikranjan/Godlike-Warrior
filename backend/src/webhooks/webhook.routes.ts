import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { encryptText } from '../lib/crypto';
import { authenticate, requireAdminTotp } from '../middleware/auth';
import { recordAuditLog } from '../lib/audit';
import {
  EVENT_REGISTRY,
  groupEventsByCategory,
  SUBSCRIBABLE_WEBHOOK_EVENTS,
  validateSubscribedEvents,
} from '../events/event-registry';
import { getOutboxMetrics } from '../events/outbox.service';
import { getSocketMetrics } from '../realtime/socket-manager';
import { generateWebhookSecret } from './webhook-signature.service';
import { validateWebhookDestinationUrl } from './webhook-security.service';
import {
  getWebhookQueueMetrics,
  scheduleDeliveryJob,
  sendTestWebhook,
} from './webhook-delivery.service';

const router = Router();

function serializeEndpoint(ep: any) {
  return {
    id: ep.id,
    name: ep.name,
    description: ep.description,
    url: ep.url,
    events: ep.events,
    scope: ep.scope,
    collegeId: ep.collegeId,
    ownerId: ep.ownerId,
    isActive: ep.isActive,
    lastDeliveredAt: ep.lastDeliveredAt,
    createdAt: ep.createdAt,
    updatedAt: ep.updatedAt,
    hasSecret: Boolean(ep.encryptedSecret),
  };
}

function assertEndpointAccess(req: any, endpoint: { scope: string; collegeId: string | null; ownerId: string }) {
  if (req.user.role === 'SUPER_ADMIN') return true;
  if (req.user.role === 'COLLEGE_ADMIN' && endpoint.scope === 'COLLEGE' && endpoint.collegeId === req.user.collegeId) {
    return true;
  }
  return false;
}

router.get('/webhooks/events', authenticate, requireAdminTotp, (_req, res) => {
  return res.json({
    events: SUBSCRIBABLE_WEBHOOK_EVENTS,
    categories: groupEventsByCategory(),
  });
});

router.get('/webhooks/analytics', authenticate, requireAdminTotp, async (req, res) => {
  if (req.user!.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Super Admin access required' });
  }

  const [
    activeEndpoints,
    totalEndpoints,
    totalDeliveries,
    deliveredCount,
    failedCount,
    pendingCount,
    avgLatency,
    lastDelivered,
    lastFailed,
    outbox,
    queue,
  ] = await Promise.all([
    prisma.webhookEndpoint.count({ where: { isActive: true } }),
    prisma.webhookEndpoint.count(),
    prisma.webhookDelivery.count(),
    prisma.webhookDelivery.count({ where: { status: 'DELIVERED' } }),
    prisma.webhookDelivery.count({ where: { status: 'FAILED' } }),
    prisma.webhookDelivery.count({ where: { status: { in: ['PENDING', 'PROCESSING', 'RETRYING'] } } }),
    prisma.webhookDelivery.aggregate({ _avg: { latencyMs: true }, where: { latencyMs: { not: null } } }),
    prisma.webhookDelivery.findFirst({
      where: { status: 'DELIVERED' },
      orderBy: { deliveredAt: 'desc' },
      select: { id: true, deliveredAt: true, endpointId: true },
    }),
    prisma.webhookDelivery.findFirst({
      where: { status: 'FAILED' },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, updatedAt: true, lastError: true, endpointId: true },
    }),
    getOutboxMetrics(),
    getWebhookQueueMetrics(),
  ]);

  const successRate = totalDeliveries > 0 ? Math.round((deliveredCount / totalDeliveries) * 1000) / 10 : 100;

  return res.json({
    webhooks: {
      activeEndpoints,
      totalEndpoints,
      totalDeliveries,
      deliveredCount,
      failedCount,
      pendingCount,
      successRate,
      averageLatencyMs: Math.round(avgLatency._avg.latencyMs ?? 0),
      lastDelivered,
      lastFailed,
    },
    outbox,
    queue,
    sockets: getSocketMetrics(),
  });
});

router.get('/webhooks', authenticate, requireAdminTotp, async (req, res) => {
  const isSuper = req.user!.role === 'SUPER_ADMIN';
  if (!isSuper && req.user!.role !== 'COLLEGE_ADMIN') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const endpoints = await prisma.webhookEndpoint.findMany({
    where: isSuper ? {} : { scope: 'COLLEGE', collegeId: req.user!.collegeId || '__none__' },
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { deliveries: true } } },
  });

  return res.json({
    endpoints: endpoints.map((ep) => ({
      ...serializeEndpoint(ep),
      deliveryCount: ep._count.deliveries,
    })),
  });
});

router.post('/webhooks', authenticate, requireAdminTotp, async (req, res) => {
  const isSuper = req.user!.role === 'SUPER_ADMIN';
  if (!isSuper && req.user!.role !== 'COLLEGE_ADMIN') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const { name, description, url, events, scope = 'GLOBAL', isActive = true } = req.body || {};
  if (!name || !url) {
    return res.status(400).json({ error: 'name and url are required' });
  }

  const resolvedScope = isSuper ? String(scope).toUpperCase() : 'COLLEGE';
  if (!['GLOBAL', 'COLLEGE', 'DISCORD'].includes(resolvedScope)) {
    return res.status(400).json({ error: 'Invalid scope' });
  }

  const urlCheck = await validateWebhookDestinationUrl(String(url));
  if (!urlCheck.valid) {
    return res.status(400).json({ error: urlCheck.error });
  }

  const evCheck = validateSubscribedEvents(events);
  if (!evCheck.valid) {
    return res.status(400).json({ error: `Invalid event subscriptions: ${evCheck.invalid.join(', ')}` });
  }

  const plainSecret = generateWebhookSecret();
  const endpoint = await prisma.webhookEndpoint.create({
    data: {
      name: String(name).trim(),
      description: description ? String(description).trim() : null,
      url: urlCheck.url!.toString(),
      encryptedSecret: encryptText(plainSecret),
      events: evCheck.normalized,
      scope: resolvedScope,
      collegeId: resolvedScope === 'COLLEGE' ? req.user!.collegeId : null,
      ownerId: req.user!.id,
      isActive: Boolean(isActive),
    },
  });

  await recordAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: 'WEBHOOK_ENDPOINT_CREATED',
    entityType: 'WebhookEndpoint',
    entityId: endpoint.id,
    afterValue: { name: endpoint.name, url: endpoint.url, scope: endpoint.scope, events: endpoint.events },
  });

  // Secret is returned ONCE at creation
  return res.status(201).json({
    endpoint: serializeEndpoint(endpoint),
    signingSecret: plainSecret,
  });
});

router.get('/webhooks/:id', authenticate, requireAdminTotp, async (req, res) => {
  const endpoint = await prisma.webhookEndpoint.findUnique({ where: { id: req.params.id } });
  if (!endpoint) return res.status(404).json({ error: 'Webhook endpoint not found' });
  if (!assertEndpointAccess(req, endpoint)) return res.status(403).json({ error: 'Forbidden' });
  return res.json({ endpoint: serializeEndpoint(endpoint) });
});

router.patch('/webhooks/:id', authenticate, requireAdminTotp, async (req, res) => {
  const endpoint = await prisma.webhookEndpoint.findUnique({ where: { id: req.params.id } });
  if (!endpoint) return res.status(404).json({ error: 'Webhook endpoint not found' });
  if (!assertEndpointAccess(req, endpoint)) return res.status(403).json({ error: 'Forbidden' });

  const { name, description, url, events, isActive } = req.body || {};
  const data: Record<string, any> = {};
  if (name !== undefined) data.name = String(name).trim();
  if (description !== undefined) data.description = description ? String(description).trim() : null;
  if (isActive !== undefined) data.isActive = Boolean(isActive);

  if (url !== undefined) {
    const urlCheck = await validateWebhookDestinationUrl(String(url));
    if (!urlCheck.valid) return res.status(400).json({ error: urlCheck.error });
    data.url = urlCheck.url!.toString();
  }
  if (events !== undefined) {
    const evCheck = validateSubscribedEvents(events);
    if (!evCheck.valid) {
      return res.status(400).json({ error: `Invalid event subscriptions: ${evCheck.invalid.join(', ')}` });
    }
    data.events = evCheck.normalized;
  }

  const updated = await prisma.webhookEndpoint.update({
    where: { id: endpoint.id },
    data,
  });
  return res.json({ endpoint: serializeEndpoint(updated) });
});

router.delete('/webhooks/:id', authenticate, requireAdminTotp, async (req, res) => {
  const endpoint = await prisma.webhookEndpoint.findUnique({ where: { id: req.params.id } });
  if (!endpoint) return res.status(404).json({ error: 'Webhook endpoint not found' });
  if (!assertEndpointAccess(req, endpoint)) return res.status(403).json({ error: 'Forbidden' });

  await prisma.webhookEndpoint.delete({ where: { id: endpoint.id } });
  await recordAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: 'WEBHOOK_ENDPOINT_DELETED',
    entityType: 'WebhookEndpoint',
    entityId: endpoint.id,
  });
  return res.json({ ok: true });
});

router.post('/webhooks/:id/rotate-secret', authenticate, requireAdminTotp, async (req, res) => {
  const endpoint = await prisma.webhookEndpoint.findUnique({ where: { id: req.params.id } });
  if (!endpoint) return res.status(404).json({ error: 'Webhook endpoint not found' });
  if (!assertEndpointAccess(req, endpoint)) return res.status(403).json({ error: 'Forbidden' });

  const newSecret = generateWebhookSecret();
  const updated = await prisma.webhookEndpoint.update({
    where: { id: endpoint.id },
    data: {
      encryptedSecret: encryptText(newSecret),
      secretVersion: { increment: 1 },
    },
  });

  await recordAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: 'WEBHOOK_SECRET_ROTATED',
    entityType: 'WebhookEndpoint',
    entityId: endpoint.id,
  });

  return res.json({
    endpoint: serializeEndpoint(updated),
    signingSecret: newSecret,
  });
});

router.post('/webhooks/:id/test', authenticate, requireAdminTotp, async (req, res) => {
  const endpoint = await prisma.webhookEndpoint.findUnique({ where: { id: req.params.id } });
  if (!endpoint) return res.status(404).json({ error: 'Webhook endpoint not found' });
  if (!assertEndpointAccess(req, endpoint)) return res.status(403).json({ error: 'Forbidden' });

  const delivery = await sendTestWebhook(endpoint.id);
  return res.json({ delivery });
});

router.get('/webhooks/:id/deliveries', authenticate, requireAdminTotp, async (req, res) => {
  const endpoint = await prisma.webhookEndpoint.findUnique({ where: { id: req.params.id } });
  if (!endpoint) return res.status(404).json({ error: 'Webhook endpoint not found' });
  if (!assertEndpointAccess(req, endpoint)) return res.status(403).json({ error: 'Forbidden' });

  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
  const deliveries = await prisma.webhookDelivery.findMany({
    where: { endpointId: endpoint.id },
    orderBy: { createdAt: 'desc' },
    skip: (page - 1) * limit,
    take: limit,
    include: { event: { select: { id: true, eventType: true, createdAt: true } } },
  });
  return res.json({ deliveries, page, limit });
});

router.get('/webhook-deliveries', authenticate, requireAdminTotp, async (req, res) => {
  const isSuper = req.user!.role === 'SUPER_ADMIN';
  if (!isSuper && req.user!.role !== 'COLLEGE_ADMIN') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 25)));
  const status = req.query.status ? String(req.query.status) : undefined;
  const endpointId = req.query.endpointId ? String(req.query.endpointId) : undefined;
  const eventType = req.query.eventType ? String(req.query.eventType) : undefined;

  const where: any = {
    ...(status ? { status } : {}),
    ...(endpointId ? { endpointId } : {}),
    ...(eventType ? { event: { eventType } } : {}),
    ...(!isSuper ? { endpoint: { scope: 'COLLEGE', collegeId: req.user!.collegeId || '__none__' } } : {}),
  };

  const [deliveries, total] = await Promise.all([
    prisma.webhookDelivery.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        endpoint: { select: { id: true, name: true, url: true, scope: true } },
        event: { select: { id: true, eventType: true, entityType: true, entityId: true, payload: true, createdAt: true } },
      },
    }),
    prisma.webhookDelivery.count({ where }),
  ]);

  return res.json({ deliveries, total, page, limit });
});

router.get('/webhook-deliveries/:id', authenticate, requireAdminTotp, async (req, res) => {
  const delivery = await prisma.webhookDelivery.findUnique({
    where: { id: req.params.id },
    include: {
      endpoint: true,
      event: true,
    },
  });
  if (!delivery) return res.status(404).json({ error: 'Delivery not found' });
  if (!assertEndpointAccess(req, delivery.endpoint)) return res.status(403).json({ error: 'Forbidden' });

  return res.json({
    delivery: {
      ...delivery,
      endpoint: serializeEndpoint(delivery.endpoint),
    },
  });
});

router.post('/webhook-deliveries/:id/retry', authenticate, requireAdminTotp, async (req, res) => {
  const delivery = await prisma.webhookDelivery.findUnique({
    where: { id: req.params.id },
    include: { endpoint: true },
  });
  if (!delivery) return res.status(404).json({ error: 'Delivery not found' });
  if (!assertEndpointAccess(req, delivery.endpoint)) return res.status(403).json({ error: 'Forbidden' });

  await prisma.webhookDelivery.update({
    where: { id: delivery.id },
    data: { status: 'PENDING', nextRetryAt: new Date() },
  });
  await scheduleDeliveryJob(delivery.id, 0);
  return res.json({ ok: true });
});

router.post('/webhook-deliveries/:id/cancel', authenticate, requireAdminTotp, async (req, res) => {
  const delivery = await prisma.webhookDelivery.findUnique({
    where: { id: req.params.id },
    include: { endpoint: true },
  });
  if (!delivery) return res.status(404).json({ error: 'Delivery not found' });
  if (!assertEndpointAccess(req, delivery.endpoint)) return res.status(403).json({ error: 'Forbidden' });

  await prisma.webhookDelivery.update({
    where: { id: delivery.id },
    data: { status: 'CANCELLED', nextRetryAt: null },
  });
  return res.json({ ok: true });
});

export default router;

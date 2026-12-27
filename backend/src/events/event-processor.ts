import * as Sentry from '@sentry/node';
import {
  claimPendingOutboxBatch,
  markOutboxFailed,
  markOutboxProcessed,
} from './outbox.service';
import type { DomainEventEnvelope, DomainEventType } from './event-types';
import { publishDomainEventToRealtime } from '../realtime/realtime-publisher';
import { enqueueWebhookDeliveriesForEvent } from '../webhooks/webhook-delivery.service';

let pollTimer: NodeJS.Timeout | null = null;
let draining = false;

export async function processOutboxOnce(): Promise<number> {
  if (draining) return 0;
  draining = true;
  let processedCount = 0;

  try {
    const batch = await claimPendingOutboxBatch(25);
    for (const row of batch) {
      const envelope: DomainEventEnvelope = {
        id: row.id,
        type: row.eventType as DomainEventType,
        version: row.eventVersion,
        occurredAt: row.createdAt.toISOString(),
        source: 'godlike-warriors',
        correlationId: row.correlationId,
        entityType: row.entityType,
        entityId: row.entityId,
        data: (row.payload as Record<string, unknown>) || {},
      };

      try {
        // 1. Real-time Socket.IO dispatch (never throws)
        publishDomainEventToRealtime(envelope);

        // 2. Enqueue outgoing webhooks (BullMQ / async)
        await enqueueWebhookDeliveriesForEvent(envelope);

        await markOutboxProcessed(row.id);
        processedCount += 1;
      } catch (err: any) {
        Sentry.captureException(err, { extra: { outboxEventId: row.id, eventType: row.eventType } });
        await markOutboxFailed(row.id, row.attempts, String(err?.message || err));
      }
    }
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('[gw-outbox] poll cycle error:', (err as any)?.message || err);
    }
  } finally {
    draining = false;
  }

  return processedCount;
}

export function triggerOutboxDrain() {
  if (process.env.NODE_ENV === 'test') return;
  setImmediate(() => {
    processOutboxOnce().catch(() => {});
  });
}

export function startOutboxProcessor(intervalMs = 5000) {
  if (pollTimer) return;
  pollTimer = setInterval(() => {
    processOutboxOnce().catch(() => {});
  }, intervalMs);
  // Kick off an immediate recovery drain on startup
  processOutboxOnce().catch(() => {});
}

export function stopOutboxProcessor() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

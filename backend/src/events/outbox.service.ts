import os from 'os';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { isValidEventType, sanitizeEventPayload } from './event-registry';
import type { DomainEventType } from './event-types';

const WORKER_ID = `${os.hostname()}-${process.pid}`;

export interface RecordOutboxInput {
  eventType: DomainEventType;
  entityType: string;
  entityId: string;
  correlationId?: string | null;
  payload: Record<string, unknown>;
}

/**
 * Persists a domain event inside the caller's PostgreSQL transaction so business
 * state changes and outbox events commit atomically.
 */
export async function recordOutboxEventTx(
  tx: Prisma.TransactionClient,
  input: RecordOutboxInput
) {
  if (!isValidEventType(input.eventType)) {
    throw new Error(`Invalid domain event type: ${input.eventType}`);
  }
  return tx.outboxEvent.create({
    data: {
      eventType: input.eventType,
      eventVersion: 1,
      entityType: input.entityType,
      entityId: input.entityId,
      correlationId: input.correlationId ?? null,
      payload: sanitizeEventPayload(input.payload) as Prisma.InputJsonValue,
      status: 'PENDING',
    },
  });
}

/**
 * Atomically claims up to `batchSize` pending outbox events using SKIP LOCKED
 * semantics so multiple backend instances never double-process an event.
 */
export async function claimPendingOutboxBatch(batchSize = 25) {
  const now = new Date();
  const staleLockCutoff = new Date(now.getTime() - 60_000);

  return prisma.$transaction(async (tx) => {
    const candidates = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "OutboxEvent"
      WHERE (
        ("status" = 'PENDING' AND "nextRetryAt" <= ${now})
        OR ("status" = 'PROCESSING' AND "lockedAt" < ${staleLockCutoff})
      )
      ORDER BY "createdAt" ASC
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    `;

    if (candidates.length === 0) return [];

    const ids = candidates.map((c) => c.id);
    await tx.outboxEvent.updateMany({
      where: { id: { in: ids } },
      data: {
        status: 'PROCESSING',
        lockedAt: now,
        lockedBy: WORKER_ID,
      },
    });

    return tx.outboxEvent.findMany({
      where: { id: { in: ids } },
      orderBy: { createdAt: 'asc' },
    });
  });
}

export async function markOutboxProcessed(eventId: string) {
  await prisma.outboxEvent.update({
    where: { id: eventId },
    data: {
      status: 'PROCESSED',
      processedAt: new Date(),
      lockedAt: null,
      lockedBy: null,
      lastError: null,
    },
  });
}

export async function markOutboxFailed(eventId: string, attempts: number, errorMessage: string) {
  const nextAttempt = attempts + 1;
  const maxAttempts = 6;
  const backoffMs = Math.min(300_000, 5_000 * Math.pow(2, nextAttempt - 1));
  await prisma.outboxEvent.update({
    where: { id: eventId },
    data: {
      status: nextAttempt >= maxAttempts ? 'FAILED' : 'PENDING',
      attempts: nextAttempt,
      lastError: errorMessage.slice(0, 1000),
      nextRetryAt: new Date(Date.now() + backoffMs),
      lockedAt: null,
      lockedBy: null,
    },
  });
}

export async function getOutboxMetrics() {
  const [pending, processing, processed, failed, oldestPending] = await Promise.all([
    prisma.outboxEvent.count({ where: { status: 'PENDING' } }),
    prisma.outboxEvent.count({ where: { status: 'PROCESSING' } }),
    prisma.outboxEvent.count({ where: { status: 'PROCESSED' } }),
    prisma.outboxEvent.count({ where: { status: 'FAILED' } }),
    prisma.outboxEvent.findFirst({
      where: { status: { in: ['PENDING', 'PROCESSING'] } },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    }),
  ]);
  return {
    pending,
    processing,
    processed,
    failed,
    oldestUnprocessedAt: oldestPending?.createdAt ?? null,
  };
}

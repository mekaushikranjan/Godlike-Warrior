import { EVENT_REGISTRY } from '../events/event-registry';
import type { DomainEventEnvelope } from '../events/event-types';
import { getSocketServer } from '../lib/realtime';
import { socketMetrics } from './socket-auth';

/**
 * Publishes a standardized domain event to authorized Socket.IO rooms.
 * Never broadcasts private events to public rooms.
 */
export function publishDomainEventToRealtime(event: DomainEventEnvelope) {
  const io = getSocketServer();
  if (!io) return;

  const def = EVENT_REGISTRY[event.type];
  if (!def) return;

  const data = event.data as Record<string, any>;
  const payload = {
    eventId: event.id,
    type: event.type,
    occurredAt: event.occurredAt,
    entityType: event.entityType,
    entityId: event.entityId,
    data,
  };

  if (def.visibility === 'PUBLIC' && data.tournamentId) {
    io.to(`tournament:${data.tournamentId}`).emit(def.socketEvent, payload);
    // Keep legacy bracket:update event active for existing listeners
    io.to(`tournament:${data.tournamentId}`).emit('bracket:update', {
      tournamentId: data.tournamentId,
      eventId: event.id,
      action: def.socketEvent,
      payload: data,
      timestamp: event.occurredAt,
    });
    socketMetrics.eventsPublished += 1;
  }

  if (data.matchId) {
    io.to(`match:${data.matchId}`).emit(def.socketEvent, payload);
    socketMetrics.eventsPublished += 1;
  }

  if (data.teamId) {
    io.to(`team:${data.teamId}`).emit(def.socketEvent, payload);
  }

  if (data.collegeId) {
    io.to(`college:${data.collegeId}`).emit(def.socketEvent, payload);
    io.to(`admin:college:${data.collegeId}`).emit(def.socketEvent, payload);
  }

  if (
    event.type.startsWith('sponsor.') ||
    event.type.startsWith('college.') ||
    event.type === 'match.disputed' ||
    event.type === 'registration.created'
  ) {
    io.to('admin:super').emit(def.socketEvent, payload);
  }
}

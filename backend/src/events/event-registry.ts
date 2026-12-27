import type { DomainEventCategory, DomainEventType, EventDefinition } from './event-types';

export const EVENT_REGISTRY: Record<DomainEventType, EventDefinition> = {
  'tournament.created': {
    type: 'tournament.created',
    category: 'Tournaments',
    description: 'A new tournament was created and published.',
    visibility: 'PUBLIC',
    socketEvent: 'tournament:created',
  },
  'tournament.updated': {
    type: 'tournament.updated',
    category: 'Tournaments',
    description: 'Tournament configuration or schedule was updated.',
    visibility: 'PUBLIC',
    socketEvent: 'tournament:updated',
  },
  'tournament.started': {
    type: 'tournament.started',
    category: 'Tournaments',
    description: 'A tournament transitioned to active play.',
    visibility: 'PUBLIC',
    socketEvent: 'tournament:started',
  },
  'tournament.completed': {
    type: 'tournament.completed',
    category: 'Tournaments',
    description: 'A tournament completed and final standings were recorded.',
    visibility: 'PUBLIC',
    socketEvent: 'tournament:completed',
  },
  'tournament.cancelled': {
    type: 'tournament.cancelled',
    category: 'Tournaments',
    description: 'A tournament was cancelled.',
    visibility: 'PUBLIC',
    socketEvent: 'tournament:cancelled',
  },
  'registration.created': {
    type: 'registration.created',
    category: 'Registrations',
    description: 'A team submitted a tournament registration.',
    visibility: 'PUBLIC',
    socketEvent: 'team:registration_submitted',
  },
  'registration.approved': {
    type: 'registration.approved',
    category: 'Registrations',
    description: 'A tournament registration was approved.',
    visibility: 'PUBLIC',
    socketEvent: 'team:registration_approved',
  },
  'registration.rejected': {
    type: 'registration.rejected',
    category: 'Registrations',
    description: 'A tournament registration was rejected.',
    visibility: 'PRIVATE',
    socketEvent: 'team:registration_rejected',
  },
  'group.created': {
    type: 'group.created',
    category: 'Groups',
    description: 'Tournament groups were created.',
    visibility: 'PUBLIC',
    socketEvent: 'group:created',
  },
  'group.teams_assigned': {
    type: 'group.teams_assigned',
    category: 'Groups',
    description: 'Teams were assigned to a tournament group.',
    visibility: 'PUBLIC',
    socketEvent: 'group:teams_assigned',
  },
  'group.allocation_completed': {
    type: 'group.allocation_completed',
    category: 'Groups',
    description: 'Group allocation and fixture generation completed.',
    visibility: 'PUBLIC',
    socketEvent: 'group:allocation_completed',
  },
  'group.standings_updated': {
    type: 'group.standings_updated',
    category: 'Groups',
    description: 'Group standings were recalculated.',
    visibility: 'PUBLIC',
    socketEvent: 'group:standings_updated',
  },
  'group.stage_completed': {
    type: 'group.stage_completed',
    category: 'Groups',
    description: 'A group stage finished all matches.',
    visibility: 'PUBLIC',
    socketEvent: 'group:stage_completed',
  },
  'qualification.completed': {
    type: 'qualification.completed',
    category: 'Qualifications',
    description: 'Qualified teams advanced from groups to knockout.',
    visibility: 'PUBLIC',
    socketEvent: 'bracket:team_advanced',
  },
  'bracket.generated': {
    type: 'bracket.generated',
    category: 'Brackets',
    description: 'A knockout bracket was seeded and generated.',
    visibility: 'PUBLIC',
    socketEvent: 'bracket:generated',
  },
  'bracket.updated': {
    type: 'bracket.updated',
    category: 'Brackets',
    description: 'Knockout bracket progression updated.',
    visibility: 'PUBLIC',
    socketEvent: 'bracket:updated',
  },
  'bracket.completed': {
    type: 'bracket.completed',
    category: 'Brackets',
    description: 'Knockout bracket concluded.',
    visibility: 'PUBLIC',
    socketEvent: 'bracket:completed',
  },
  'match.scheduled': {
    type: 'match.scheduled',
    category: 'Matches',
    description: 'A match was scheduled.',
    visibility: 'PUBLIC',
    socketEvent: 'match:scheduled',
  },
  'match.started': {
    type: 'match.started',
    category: 'Matches',
    description: 'A match went live.',
    visibility: 'PUBLIC',
    socketEvent: 'match:started',
  },
  'match.score_submitted': {
    type: 'match.score_submitted',
    category: 'Matches',
    description: 'Match scores were submitted for verification.',
    visibility: 'PRIVATE',
    socketEvent: 'match:score_submitted',
  },
  'match.result_verified': {
    type: 'match.result_verified',
    category: 'Matches',
    description: 'Match result was verified and recorded.',
    visibility: 'PUBLIC',
    socketEvent: 'match:result_verified',
  },
  'match.completed': {
    type: 'match.completed',
    category: 'Matches',
    description: 'A match completed.',
    visibility: 'PUBLIC',
    socketEvent: 'match:completed',
  },
  'match.disputed': {
    type: 'match.disputed',
    category: 'Matches',
    description: 'A match result dispute was raised.',
    visibility: 'PRIVATE',
    socketEvent: 'match:disputed',
  },
  'match.dispute_resolved': {
    type: 'match.dispute_resolved',
    category: 'Matches',
    description: 'A match dispute was resolved.',
    visibility: 'PUBLIC',
    socketEvent: 'match:dispute_resolved',
  },
  'match.result_corrected': {
    type: 'match.result_corrected',
    category: 'Matches',
    description: 'A locked match score was corrected under Four-Eyes approval.',
    visibility: 'PUBLIC',
    socketEvent: 'match:result_corrected',
  },
  'team.created': {
    type: 'team.created',
    category: 'Teams',
    description: 'A new team was created.',
    visibility: 'PRIVATE',
    socketEvent: 'team:created',
  },
  'team.roster_updated': {
    type: 'team.roster_updated',
    category: 'Teams',
    description: 'A team roster was updated.',
    visibility: 'PRIVATE',
    socketEvent: 'team:roster_updated',
  },
  'team.registration_approved': {
    type: 'team.registration_approved',
    category: 'Teams',
    description: 'A team registration was approved.',
    visibility: 'PUBLIC',
    socketEvent: 'team:registration_approved',
  },
  'player.verified': {
    type: 'player.verified',
    category: 'Players',
    description: 'A player account was verified.',
    visibility: 'PRIVATE',
    socketEvent: 'player:verified',
  },
  'college.registration_approved': {
    type: 'college.registration_approved',
    category: 'Colleges',
    description: 'A college registration was approved.',
    visibility: 'PUBLIC',
    socketEvent: 'college:registration_approved',
  },
  'college.document_reviewed': {
    type: 'college.document_reviewed',
    category: 'Colleges',
    description: 'A college verification document was reviewed.',
    visibility: 'PRIVATE',
    socketEvent: 'college:document_reviewed',
  },
  'sponsor.application_submitted': {
    type: 'sponsor.application_submitted',
    category: 'Sponsors',
    description: 'A new sponsor application was submitted.',
    visibility: 'PRIVATE',
    socketEvent: 'sponsor:application_submitted',
  },
  'sponsor.approved': {
    type: 'sponsor.approved',
    category: 'Sponsors',
    description: 'A sponsor application was approved.',
    visibility: 'PUBLIC',
    socketEvent: 'sponsor:application_approved',
  },
  'webhook.test': {
    type: 'webhook.test',
    category: 'Tournaments',
    description: 'Synthetic test event for webhook endpoint verification.',
    visibility: 'PRIVATE',
    socketEvent: 'webhook:test',
  },
};

export const SUBSCRIBABLE_WEBHOOK_EVENTS: EventDefinition[] = Object.values(EVENT_REGISTRY).filter(
  (e) => e.type !== 'webhook.test'
);

export function isValidEventType(eventType: string): eventType is DomainEventType {
  return Object.prototype.hasOwnProperty.call(EVENT_REGISTRY, eventType);
}

export function validateSubscribedEvents(events: unknown): { valid: boolean; invalid: string[]; normalized: DomainEventType[] } {
  if (!Array.isArray(events) || events.length === 0) {
    return { valid: false, invalid: ['At least one valid event type is required'], normalized: [] };
  }
  const invalid: string[] = [];
  const normalized: DomainEventType[] = [];
  for (const ev of events) {
    const str = String(ev);
    if (str === '*') {
      for (const def of SUBSCRIBABLE_WEBHOOK_EVENTS) {
        if (!normalized.includes(def.type)) normalized.push(def.type);
      }
      continue;
    }
    if (!isValidEventType(str) || str === 'webhook.test') {
      invalid.push(str);
    } else if (!normalized.includes(str)) {
      normalized.push(str);
    }
  }
  return { valid: invalid.length === 0 && normalized.length > 0, invalid, normalized };
}

export function groupEventsByCategory(): Record<DomainEventCategory, EventDefinition[]> {
  const grouped = {} as Record<DomainEventCategory, EventDefinition[]>;
  for (const def of SUBSCRIBABLE_WEBHOOK_EVENTS) {
    if (!grouped[def.category]) grouped[def.category] = [];
    grouped[def.category].push(def);
  }
  return grouped;
}

const SENSITIVE_KEYS = new Set([
  'encryptedSecret',
  'totpSecretEnc',
  'passwordHash',
  'storageKey',
  'encryptionIv',
  'encryptionTag',
  'accessToken',
  'refreshToken',
  'token',
  'secret',
]);

export function sanitizeEventPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload || {})) {
    if (SENSITIVE_KEYS.has(k)) continue;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      clean[k] = sanitizeEventPayload(v as Record<string, unknown>);
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

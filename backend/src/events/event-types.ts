export const DOMAIN_EVENT_CATEGORIES = [
  'Tournaments',
  'Registrations',
  'Groups',
  'Qualifications',
  'Brackets',
  'Matches',
  'Teams',
  'Players',
  'Colleges',
  'Sponsors',
] as const;

export type DomainEventCategory = (typeof DOMAIN_EVENT_CATEGORIES)[number];

export type DomainEventType =
  | 'tournament.created'
  | 'tournament.updated'
  | 'tournament.started'
  | 'tournament.completed'
  | 'tournament.cancelled'
  | 'registration.created'
  | 'registration.approved'
  | 'registration.rejected'
  | 'group.created'
  | 'group.teams_assigned'
  | 'group.allocation_completed'
  | 'group.standings_updated'
  | 'group.stage_completed'
  | 'qualification.completed'
  | 'bracket.generated'
  | 'bracket.updated'
  | 'bracket.completed'
  | 'match.scheduled'
  | 'match.started'
  | 'match.score_submitted'
  | 'match.result_verified'
  | 'match.completed'
  | 'match.disputed'
  | 'match.dispute_resolved'
  | 'match.result_corrected'
  | 'team.created'
  | 'team.roster_updated'
  | 'team.registration_approved'
  | 'player.verified'
  | 'college.registration_approved'
  | 'college.document_reviewed'
  | 'sponsor.application_submitted'
  | 'sponsor.approved'
  | 'webhook.test';

export interface DomainEventEnvelope<T = Record<string, unknown>> {
  id: string;
  type: DomainEventType;
  version: number;
  occurredAt: string;
  source: 'godlike-warriors';
  correlationId: string | null;
  entityType: string;
  entityId: string;
  data: T;
}

export interface EventDefinition {
  type: DomainEventType;
  category: DomainEventCategory;
  description: string;
  visibility: 'PUBLIC' | 'PRIVATE';
  socketEvent: string;
}

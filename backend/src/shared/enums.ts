export const COLLEGE_TYPES = ['UNIVERSITY', 'COLLEGE', 'INSTITUTE', 'POLYTECHNIC'] as const;
export type CollegeType = (typeof COLLEGE_TYPES)[number];

export const REGISTRATION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'NEEDS_INFORMATION',
  'APPROVED',
  'REJECTED',
  'SUSPENDED',
  'RENEWAL_DUE',
] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export const SEASON_STATUSES = [
  'PLANNING',
  'CONFIRMED',
  'PUBLISHED',
  'RUNNING',
  'COMPLETED',
] as const;
export type SeasonStatus = (typeof SEASON_STATUSES)[number];

export const TOURNAMENT_LEVELS = [
  'CAMPUS',
  'COLLEGE',
  'CITY',
  'STATE',
  'NATIONAL',
] as const;
export type TournamentLevel = (typeof TOURNAMENT_LEVELS)[number];

export const LEVEL_ORDER: Record<TournamentLevel, number> = {
  CAMPUS: 1,
  COLLEGE: 2,
  CITY: 3,
  STATE: 4,
  NATIONAL: 5,
};

export const TOURNAMENT_TYPES = ['OPEN', 'PIPELINE'] as const;
export type TournamentType = (typeof TOURNAMENT_TYPES)[number];

export interface OpenDecisionsConfig {
  collegeLevelMode: 'REQUIRED' | 'OPTIONAL' | 'DISABLED';
  campusTournamentCreationMode: 'FREE' | 'REQUIRES_SUPER_ADMIN_APPROVAL';
  minSuperAdminAccounts: number;
  refereeRoleEnabledEarly: boolean;
  allowCollegeAdminNewUnlistedCollege: boolean;
  allowMultipleAdminsPerCollege: boolean;
  authorisationRenewalMode: 'EACH_SEASON' | 'FIXED_FORM_EXPIRY';
  showTentativeCalendarBeforeConfirmed: boolean;
}

export const DEFAULT_OPEN_DECISIONS: OpenDecisionsConfig = {
  collegeLevelMode: 'OPTIONAL',
  campusTournamentCreationMode: 'REQUIRES_SUPER_ADMIN_APPROVAL',
  minSuperAdminAccounts: 2,
  refereeRoleEnabledEarly: false,
  allowCollegeAdminNewUnlistedCollege: true,
  allowMultipleAdminsPerCollege: false,
  authorisationRenewalMode: 'EACH_SEASON',
  showTentativeCalendarBeforeConfirmed: false,
};

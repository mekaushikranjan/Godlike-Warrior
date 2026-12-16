const LABEL_MAP: Record<string, string> = {
  // Levels
  CAMPUS: 'Campus',
  COLLEGE: 'College',
  CITY: 'City',
  STATE: 'State',
  NATIONAL: 'National',

  // Tournament & Match Statuses
  UPCOMING: 'Upcoming',
  REGISTRATION_OPEN: 'Registration Open',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  SCHEDULED: 'Scheduled',
  LIVE: 'Live',
  PENDING_PROOF: 'Pending Proof',
  LOCKED: 'Final',
  DISPUTED: 'Disputed',

  // Types
  PIPELINE: 'Qualifier Series',
  OPEN: 'Open Entry',

  // Formats
  SINGLE_ELIMINATION: 'Single Elimination',
  DOUBLE_ELIMINATION: 'Double Elimination',
  SWISS_TO_PLAYOFFS: 'Swiss + Playoffs',
  LOBBY_POINTS: 'Lobby Points',
  GROUP_STAGE_FINALS: 'Group Stage + Finals',
  ROUND_ROBIN: 'Round Robin',

  // Venues
  ONLINE: 'Online',

  // Roles
  PLAYER: 'Player',
  COLLEGE_ADMIN: 'College Admin',
  SUPER_ADMIN: 'Super Admin',

  // Registration & Approval Statuses
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under Review',
  NEEDS_INFORMATION: 'Action Required',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  SUSPENDED: 'Suspended',
  RENEWAL_DUE: 'Renewal Due',

  // Proof Categories
  GOVT_ID: 'Govt ID / Masked Aadhaar',
  COLLEGE_ID: 'College ID / Bonafide',
  SELFIE_WITH_ID: 'Selfie with ID',
  GUARDIAN_CONSENT: 'Guardian Consent Form',
  SIGNED_AUTHORISATION: 'Signed Authorisation Form',
  ADMIN_GOVT_ID: 'Applicant Govt ID',
  ADMIN_COLLEGE_ID: 'College ID / Appointment Letter',

  // Verification & Game ID Statuses
  NOT_UPLOADED: 'Not Uploaded',
  VERIFIED: 'Verified',
  EXPIRED: 'Expired',
  UNVERIFIED: 'Unverified',
  NEEDS_UPDATE: 'Needs Update',

  // Team Member Statuses
  INVITED: 'Invited',
  REQUESTED: 'Join Request',
  ACTIVE: 'Starter',
  SUBSTITUTE: 'Substitute',
  LEFT: 'Left',
  REMOVED: 'Removed',

  // Platforms & Institution Types
  PC: 'PC',
  MOBILE: 'Mobile',
  CONSOLE: 'Console',
  ENGINEERING: 'Engineering',
  ARTS_SCIENCE: 'Arts & Science',
  MANAGEMENT: 'Management',
  MEDICAL: 'Medical',
  LAW: 'Law',
  POLYTECHNIC: 'Polytechnic',
  UNIVERSITY_CAMPUS: 'University Campus',
  OTHER: 'Other',

  // Super Admin Operations & Tiers
  PENDING: 'Pending Review',
  HOLD: 'On Hold',
  RESOLVED: 'Resolved',
  DISMISSED: 'Dismissed',
  WITHDRAWN: 'Withdrawn',
  QUALIFIED_ACCEPTED: 'Qualified & Accepted',
  QUALIFIED_DECLINED: 'Qualified & Declined',
  PENDING_SECOND_ADMIN: 'Pending Second Super Admin',
  TITLE: 'Title Tier',
  GOLD: 'Gold Tier',
  SILVER: 'Silver Tier',
  PARTNER: 'Partner Tier',
  PLANNING: 'Planning',
  ARCHIVED: 'Archived',
};

export function formatEnumLabel(value?: string | null): string {
  if (!value) return '';
  if (LABEL_MAP[value]) return LABEL_MAP[value];
  // Only transform pure UPPER_SNAKE_CASE enums; preserve human-entered names like "IIT Bombay / Hybrid"
  if (!/^[A-Z0-9_]+$/.test(value)) return value;
  return value
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function formatDateRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();

  if (sameMonth) {
    const month = start.toLocaleDateString('en-IN', { month: 'short' });
    return `${start.getDate()}–${end.getDate()} ${month} ${end.getFullYear()}`;
  }
  const fmtStart = start.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  const fmtEnd = end.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `${fmtStart} – ${fmtEnd}`;
}

import { z } from 'zod';
import {
  COLLEGE_TYPES,
  REGISTRATION_STATUSES,
  SEASON_STATUSES,
  TOURNAMENT_LEVELS,
  TOURNAMENT_TYPES,
} from './enums';

export const otpRequestSchema = z.object({
  identifier: z.string().min(3),
  channel: z.enum(['EMAIL', 'PHONE']),
  turnstileToken: z.string().optional(),
});

export const otpVerifySchema = z.object({
  identifier: z.string().min(3),
  code: z.string().length(6),
  name: z.string().min(2).max(120).optional(),
});

export const loginSchema = z.object({
  identifier: z.string().min(3),
  password: z.string().min(6),
  totpCode: z.string().length(6).optional(),
  turnstileToken: z.string().optional(),
});

export const collegeRegistrationSchema = z
  .object({
    existingCollegeId: z.string().optional(),
    name: z.string().trim().min(2, 'Enter college or institution name').max(200),
    type: z.enum(COLLEGE_TYPES).default('COLLEGE'),
    affiliatedUniversity: z.string().trim().max(200).default(''),
    address: z.string().trim().max(400).default(''),
    city: z.string().trim().max(100).default(''),
    state: z.string().trim().max(100).default(''),
    pinCode: z.string().trim().default(''),
    officialWebsite: z
      .string()
      .trim()
      .transform((v) => (v && !/^https?:\/\//i.test(v) ? `https://${v}` : v))
      .default(''),
    officialEmailDomain: z.string().trim().max(120).default(''),
    logoUrl: z.string().trim().optional().nullable(),
    registrationNumber: z.string().trim().max(120).optional().nullable(),
    principalName: z.string().trim().max(120).default(''),
    principalContact: z.string().trim().max(120).default(''),
    facultyAdvisorName: z.string().trim().max(120).optional().nullable(),
    facultyAdvisorContact: z.string().trim().max(120).optional().nullable(),
    preferredGames: z.array(z.string()).default([]),
    adminName: z.string().trim().max(120).default(''),
    adminDesignation: z.string().trim().max(120).default(''),
    adminOfficialEmail: z.string().trim().default(''),
    adminPhone: z.string().trim().max(20).default(''),
    adminCourseEndMonth: z.string().trim().max(10).optional().nullable(),
    acceptedCodeOfConduct: z.boolean().default(false),
    acceptedDataProtection: z.boolean().default(false),
    acceptedPlatformTerms: z.boolean().default(false),
    submitNow: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    const checkUrl = (val: string) => {
      try {
        const parsed = new URL(val);
        return parsed.hostname.includes('.');
      } catch {
        return false;
      }
    };

    if (data.pinCode && !/^\d{6}$/.test(data.pinCode)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['pinCode'],
        message: 'Indian PIN code must be 6 digits',
      });
    }
    if (data.officialWebsite && !checkUrl(data.officialWebsite)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['officialWebsite'],
        message: 'Enter a valid official website URL (e.g. https://college.ac.in)',
      });
    }
    if (data.adminOfficialEmail && !z.string().email().safeParse(data.adminOfficialEmail).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['adminOfficialEmail'],
        message: 'Enter a valid email address',
      });
    }

    if (!data.submitNow) return;

    const reqText: Array<[keyof typeof data, number, string]> = [
      ['affiliatedUniversity', 2, 'Affiliated university or board is required'],
      ['address', 5, 'Campus address must be at least 5 characters'],
      ['city', 2, 'City is required'],
      ['state', 2, 'State is required'],
      ['officialEmailDomain', 3, 'Official email domain is required (e.g. college.ac.in)'],
      ['principalName', 2, 'Principal / Director / Registrar name is required'],
      ['principalContact', 5, 'Principal / Director contact is required'],
      ['adminName', 2, 'Applicant full name is required'],
      ['adminDesignation', 2, 'Applicant designation is required'],
      ['adminPhone', 8, 'Valid phone number is required'],
    ];

    for (const [key, minLen, message] of reqText) {
      if (String(data[key] || '').length < minLen) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message });
      }
    }
    if (!/^\d{6}$/.test(data.pinCode)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['pinCode'],
        message: 'Indian PIN code must be 6 digits',
      });
    }
    if (!data.officialWebsite || !checkUrl(data.officialWebsite)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['officialWebsite'],
        message: 'Official website is required',
      });
    }
    if (!data.logoUrl || !data.logoUrl.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['logoUrl'],
        message: 'College logo is required',
      });
    }
    if (!z.string().email().safeParse(data.adminOfficialEmail).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['adminOfficialEmail'],
        message: 'Official college email is required',
      });
    }
    if (!data.acceptedCodeOfConduct) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['acceptedCodeOfConduct'],
        message: 'Code of conduct must be accepted before submitting',
      });
    }
    if (!data.acceptedDataProtection) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['acceptedDataProtection'],
        message: 'Data protection duties must be accepted before submitting',
      });
    }
    if (!data.acceptedPlatformTerms) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['acceptedPlatformTerms'],
        message: 'Platform terms must be accepted before submitting',
      });
    }
  });

export const collegePublicProfileSchema = z.object({
  description: z.string().max(2000).optional(),
  logoUrl: z.string().optional().nullable(),
  bannerUrl: z.string().optional().nullable(),
  socialLinks: z.record(z.string()).optional(),
  publicContactEmail: z.string().email().optional().nullable(),
  publicContactPhone: z.string().max(20).optional().nullable(),
});

export const collegeReviewSchema = z.object({
  status: z.enum(REGISTRATION_STATUSES),
  reason: z.string().min(3).max(1000),
  authorisationValidUntil: z.string().datetime().optional(),
});

export const playerVerificationSchema = z.object({
  status: z.enum(['VERIFIED', 'REJECTED', 'SUSPENDED']),
  reason: z.string().min(3).max(500),
});

export const teamCreateSchema = z.object({
  name: z.string().min(2).max(120),
  gameId: z.string().min(1),
  logoUrl: z.string().url().optional().or(z.literal('')),
  leaderPlayerId: z.string().optional(),
  members: z
    .array(
      z.object({
        playerId: z.string().min(1),
        slotType: z.enum(['STARTER', 'SUBSTITUTE']),
        inGameRole: z.string().optional(),
      })
    )
    .default([]),
});

export const seasonCreateSchema = z.object({
  name: z.string().min(3).max(120),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  status: z.enum(SEASON_STATUSES).default('PLANNING'),
  includedGameIds: z.array(z.string()).default([]),
  activeLevels: z.array(z.enum(TOURNAMENT_LEVELS)).default(['CAMPUS', 'CITY', 'STATE', 'NATIONAL']),
  qualificationRules: z.record(z.any()).default({}),
  defaultWindows: z
    .object({
      registrationLeadDays: z.number().int().min(1).default(21),
      registrationDurationDays: z.number().int().min(1).default(14),
      rosterLockBeforeDays: z.number().int().min(0).default(3),
      checkInHoursBefore: z.number().int().min(1).default(2),
      resultDeadlineHoursAfter: z.number().int().min(1).default(12),
      advancementBufferDays: z.number().int().min(1).default(5),
    })
    .default({}),
  copyFromSeasonId: z.string().optional(),
  shiftDays: z.number().int().optional(),
});

export const tournamentCreateSchema = z.object({
  seasonId: z.string().optional().nullable(),
  gameId: z.string().min(1),
  templateId: z.string().optional().nullable(),
  name: z.string().min(3).max(200),
  bannerUrl: z.string().url().optional().nullable().or(z.literal('')),
  level: z.enum(TOURNAMENT_LEVELS),
  type: z.enum(TOURNAMENT_TYPES).default('PIPELINE'),
  city: z.string().optional().nullable(),
  state: z.string().optional().nullable(),
  venueOrOnline: z.string().default('ONLINE'),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  registrationStart: z.string().datetime().optional(),
  registrationEnd: z.string().datetime().optional(),
  rosterLockAt: z.string().datetime().optional(),
  advancementDeadline: z.string().datetime().optional(),
  maxSlots: z.number().int().min(2).max(1024).default(32),
  capPerCollege: z.number().int().min(1).max(32).default(2),
  format: z.string().default('SINGLE_ELIMINATION'),
  sponsorOpen: z.boolean().default(false),
  eligibilityRules: z.record(z.any()).default({}),
  qualificationRules: z.record(z.any()).default({}),
  prizes: z.record(z.any()).default({}),
  proofRequirements: z.record(z.any()).default({}),
  changeReason: z.string().optional(),
});

export const lockedScoreProposalSchema = z.object({
  proposedTeamAScore: z.number().int().min(0),
  proposedTeamBScore: z.number().int().min(0),
  proposedWinnerTeamId: z.string().optional().nullable(),
  reason: z.string().min(5).max(1000),
});

export const sponsorInquirySchema = z.object({
  companyName: z.string().trim().min(2).max(160),
  applicantType: z
    .enum(['COMPANY', 'STARTUP', 'LOCAL_BUSINESS', 'ALUMNI', 'INDIVIDUAL', 'COLLEGE_BODY'])
    .default('COMPANY'),
  contactName: z.string().trim().min(2).max(120),
  contactEmail: z.string().trim().toLowerCase().email(),
  contactPhone: z.string().trim().min(8).max(20),
  websiteUrl: z
    .string()
    .trim()
    .transform((v) => (v && !/^https?:\/\//i.test(v) ? `https://${v}` : v))
    .optional()
    .nullable(),
  scope: z
    .enum(['SINGLE_TOURNAMENT', 'MULTI_TOURNAMENT', 'LEVEL', 'GAME', 'SEASON'])
    .default('SINGLE_TOURNAMENT'),
  tournamentId: z.string().optional().nullable(),
  tournamentIds: z.array(z.string()).default([]),
  targetLevel: z.string().optional().nullable(),
  targetGameId: z.string().optional().nullable(),
  tier: z.enum(['TITLE', 'GOLD', 'SILVER', 'PARTNER']).default('PARTNER'),
  supportType: z
    .enum([
      'CASH',
      'PRIZES_IN_KIND',
      'EQUIPMENT',
      'VENUE_SERVICES',
      'MEDIA_TALENT',
      'PROMOTION',
      'TRAVEL_STAY',
    ])
    .default('CASH'),
  offerDescription: z.string().trim().max(2000).optional().nullable(),
  estimatedValueInr: z.number().int().min(0).max(100000000).optional().nullable(),
  requestedBenefits: z.string().trim().max(1500).optional().nullable(),
  logoUrl: z.string().trim().optional().nullable(),
  brandGuidelinesUrl: z.string().trim().optional().nullable(),
  notes: z.string().trim().max(1500).optional().nullable(),
  acceptedPolicy: z.boolean().default(true),
  otpCode: z.string().trim().optional(),
  turnstileToken: z.string().optional(),
});

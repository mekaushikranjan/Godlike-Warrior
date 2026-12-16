import { Router } from 'express';
import {
  DEFAULT_OPEN_DECISIONS,
  lockedScoreProposalSchema,
  PERMISSIONS,
  seasonCreateSchema,
  tournamentCreateSchema,
} from '../shared';
import { prisma } from '../lib/prisma';
import {
  assertCollegeOwnership,
  authenticate,
  requireAdminTotp,
  requirePermission,
} from '../middleware/auth';
import { recordAuditLog } from '../lib/audit';
import { detectSeasonClashes } from '../services/clash.service';
import { emitBracketUpdate } from '../lib/realtime';
import {
  notifyAllSuperAdmins,
  notifyCollegeAdmins,
  notifySubscribersOfTournament,
} from '../services/notifications.service';

const router = Router();

// ==============================================================================
// GAMES & TOURNAMENT TEMPLATES (PDF §3.2)
// ==============================================================================
router.get('/games', async (_req, res) => {
  const games = await prisma.game.findMany({
    include: { templates: true },
    orderBy: { name: 'asc' },
  });
  return res.json({ games });
});

router.post(
  '/games',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.GAME_MANAGE),
  async (req, res) => {
    const {
      name,
      shortCode,
      logoUrl,
      bannerUrl,
      teamSize,
      substitutesCount,
      inGameRoles,
      statFields,
      mapsAndModes,
      formats,
      scoringConfig,
      rulesMarkdown,
    } = req.body;
    if (!name || !shortCode) return res.status(400).json({ error: 'name and shortCode required' });

    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const game = await prisma.game.create({
      data: {
        slug,
        name,
        shortCode,
        logoUrl: logoUrl || null,
        bannerUrl: bannerUrl || null,
        teamSize: Number(teamSize || 5),
        substitutesCount: Number(substitutesCount || 2),
        inGameRoles: inGameRoles || [],
        statFields: statFields || [],
        mapsAndModes: mapsAndModes || [],
        formats: formats || ['SINGLE_ELIMINATION'],
        scoringConfig: scoringConfig || {},
        rulesMarkdown: rulesMarkdown || '',
      },
    });
    return res.status(201).json({ game });
  }
);

router.patch(
  '/games/:id',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.GAME_MANAGE),
  async (req, res) => {
    const allowedFields = [
      'name',
      'shortCode',
      'logoUrl',
      'bannerUrl',
      'teamSize',
      'substitutesCount',
      'inGameRoles',
      'statFields',
      'mapsAndModes',
      'formats',
      'scoringConfig',
      'rulesMarkdown',
      'isRetired',
    ] as const;
    const data: Record<string, any> = {};
    for (const key of allowedFields) {
      if (req.body?.[key] !== undefined) {
        data[key] = req.body[key];
      }
    }
    const game = await prisma.game.update({
      where: { id: req.params.id },
      data,
    });
    return res.json({ game });
  }
);

router.post(
  '/games/:id/templates',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.TEMPLATE_CREATE_EDIT),
  async (req, res) => {
    const template = await prisma.tournamentTemplate.create({
      data: {
        gameId: req.params.id,
        name: req.body.name,
        format: req.body.format || 'SINGLE_ELIMINATION',
        maxSlots: Number(req.body.maxSlots || 16),
        capPerCollege: Number(req.body.capPerCollege || 2),
        defaultSettings: req.body.defaultSettings || {},
      },
    });
    return res.status(201).json({ template });
  }
);

// ==============================================================================
// SEASONS & YEARLY CALENDAR PLANNER (PDF §4)
// ==============================================================================
router.get('/seasons', authenticate, requireAdminTotp, async (_req, res) => {
  const seasons = await prisma.season.findMany({
    include: {
      tournaments: { include: { game: true }, orderBy: { startDate: 'asc' } },
      holidayBlocks: { orderBy: { startDate: 'asc' } },
      collegeConfirmations: { include: { college: { select: { id: true, name: true } } } },
    },
    orderBy: { startDate: 'desc' },
  });
  return res.json({ seasons });
});

router.post(
  '/seasons',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.SEASON_PLAN_PUBLISH_CHANGE),
  async (req, res) => {
    const parsed = seasonCreateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const { copyFromSeasonId, shiftDays = 365, ...seasonInput } = parsed.data;

    const season = await prisma.season.create({
      data: {
        name: seasonInput.name,
        startDate: new Date(seasonInput.startDate),
        endDate: new Date(seasonInput.endDate),
        status: seasonInput.status,
        includedGameIds: seasonInput.includedGameIds,
        activeLevels: seasonInput.activeLevels,
        qualificationRules: seasonInput.qualificationRules,
        defaultWindows: seasonInput.defaultWindows,
      },
    });

    // Copy last year's season with all dates shifted forward (PDF §4.3 step 1)
    if (copyFromSeasonId) {
      const sourceTournaments = await prisma.tournament.findMany({
        where: { seasonId: copyFromSeasonId },
      });
      const shiftMs = shiftDays * 24 * 60 * 60 * 1000;
      for (const t of sourceTournaments) {
        await prisma.tournament.create({
          data: {
            seasonId: season.id,
            gameId: t.gameId,
            templateId: t.templateId,
            name: t.name.replace(/\b20\d{2}\b/g, (y) => String(Number(y) + 1)),
            level: t.level,
            type: t.type,
            city: t.city,
            state: t.state,
            venueOrOnline: t.venueOrOnline,
            startDate: new Date(t.startDate.getTime() + shiftMs),
            endDate: new Date(t.endDate.getTime() + shiftMs),
            registrationStart: new Date(t.registrationStart.getTime() + shiftMs),
            registrationEnd: new Date(t.registrationEnd.getTime() + shiftMs),
            rosterLockAt: new Date(t.rosterLockAt.getTime() + shiftMs),
            advancementDeadline: t.advancementDeadline
              ? new Date(t.advancementDeadline.getTime() + shiftMs)
              : null,
            maxSlots: t.maxSlots,
            capPerCollege: t.capPerCollege,
            format: t.format,
            sponsorOpen: t.sponsorOpen,
          },
        });
      }
    }

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: 'SEASON_CREATED',
      entityType: 'Season',
      entityId: season.id,
      afterValue: { name: season.name, copiedFrom: copyFromSeasonId || null },
      ipAddress: req.ip,
    });

    return res.status(201).json({ season });
  }
);

router.post(
  '/seasons/:id/holidays',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.SEASON_PLAN_PUBLISH_CHANGE),
  async (req, res) => {
    const holiday = await prisma.holidayEvent.create({
      data: {
        seasonId: req.params.id,
        title: req.body.title,
        category: req.body.category || 'HOLIDAY',
        startDate: new Date(req.body.startDate),
        endDate: new Date(req.body.endDate),
        state: req.body.state || null,
      },
    });
    return res.status(201).json({ holiday });
  }
);

router.get(
  '/seasons/:id/clashes',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.SEASON_PLAN_PUBLISH_CHANGE),
  async (req, res) => {
    const season = await prisma.season.findUnique({
      where: { id: req.params.id },
      include: { tournaments: true, holidayBlocks: true },
    });
    if (!season) return res.status(404).json({ error: 'Season not found' });

    const bufferDays = (season.defaultWindows as any)?.advancementBufferDays ?? 5;
    const warnings = detectSeasonClashes(season.tournaments, season.holidayBlocks, bufferDays);
    return res.json({ warnings, clashCount: warnings.length });
  }
);

router.post(
  '/seasons/:id/status',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.SEASON_PLAN_PUBLISH_CHANGE),
  async (req, res) => {
    const { status } = req.body;
    const existing = await prisma.season.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Season not found' });

    const updated = await prisma.season.update({
      where: { id: existing.id },
      data: {
        status,
        publishedAt: status === 'PUBLISHED' ? new Date() : existing.publishedAt,
      },
    });

    // Notify all approved college admins when season is published (PDF §4.3 step 8)
    if (status === 'PUBLISHED') {
      const colleges = await prisma.college.findMany({
        where: { status: 'APPROVED', adminUserId: { not: null } },
        select: { id: true },
      });
      await notifyCollegeAdmins(
        colleges.map((c) => c.id),
        `${updated.name} Calendar Published`,
        `The yearly esports calendar for ${updated.name} is published. Please confirm your college participation and authorisation.`,
        'SEASON_PUBLISHED',
        '/college-admin'
      );
    }

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: 'SEASON_STATUS_UPDATED',
      entityType: 'Season',
      entityId: existing.id,
      beforeValue: { status: existing.status },
      afterValue: { status },
      ipAddress: req.ip,
    });

    return res.json({ season: updated });
  }
);

// ==============================================================================
// TOURNAMENTS & ENTRIES (PDF §2.5, §2.6, §3.2, §4.2, §4.5)
// ==============================================================================
router.get('/tournaments/eligible', authenticate, requireAdminTotp, async (req, res) => {
  const college = req.user!.collegeId
    ? await prisma.college.findUnique({
        where: { id: req.user!.collegeId },
        include: { seasonConfirmations: true },
      })
    : null;

  const tournaments = await prisma.tournament.findMany({
    where: { isCancelled: false },
    include: {
      game: true,
      season: true,
      entries: req.user!.collegeId ? { where: { collegeId: req.user!.collegeId } } : false,
    },
    orderBy: { startDate: 'asc' },
  });

  return res.json({
    collegeStatus: college?.status ?? null,
    confirmedSeasonIds: college?.seasonConfirmations.map((c) => c.seasonId) ?? [],
    tournaments,
  });
});

router.post('/tournaments', authenticate, requireAdminTotp, async (req, res) => {
  const parsed = tournamentCreateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const isSuper = req.user!.role === 'SUPER_ADMIN';
  const data = parsed.data;

  // Enforce College Admin restrictions (PDF §2.6 & §9 Decision 2)
  let isApproved = true;
  let hostCollegeId: string | null = null;
  if (!isSuper) {
    if (!req.user!.permissions.includes(PERMISSIONS.TOURNAMENT_CREATE_CAMPUS_OWN)) {
      return res.status(403).json({ error: 'Permission denied' });
    }
    if (data.level !== 'CAMPUS') {
      return res.status(403).json({
        error: 'College admins cannot set up tournaments outside their campus.',
      });
    }
    hostCollegeId = req.user!.collegeId;
    const settings = await prisma.platformSetting.findUnique({ where: { key: 'open_decisions' } });
    const openDecisions = (settings?.value as any) || DEFAULT_OPEN_DECISIONS;
    isApproved = openDecisions.campusTournamentCreationMode === 'FREE';
  }

  // Auto-calculate registration, roster lock, and advancement dates if omitted (PDF §4.2)
  const start = new Date(data.startDate);
  const end = new Date(data.endDate);
  const regStart = data.registrationStart
    ? new Date(data.registrationStart)
    : new Date(start.getTime() - 21 * 86400000);
  const regEnd = data.registrationEnd
    ? new Date(data.registrationEnd)
    : new Date(start.getTime() - 7 * 86400000);
  const rosterLock = data.rosterLockAt
    ? new Date(data.rosterLockAt)
    : new Date(start.getTime() - 3 * 86400000);
  const advDeadline = data.advancementDeadline
    ? new Date(data.advancementDeadline)
    : new Date(end.getTime() + 5 * 86400000);

  const tournament = await prisma.tournament.create({
    data: {
      seasonId: data.seasonId || null,
      gameId: data.gameId,
      templateId: data.templateId || null,
      hostCollegeId,
      name: data.name,
      bannerUrl: data.bannerUrl || null,
      level: data.level,
      type: data.type,
      city: data.city || null,
      state: data.state || null,
      venueOrOnline: data.venueOrOnline,
      startDate: start,
      endDate: end,
      registrationStart: regStart,
      registrationEnd: regEnd,
      rosterLockAt: rosterLock,
      advancementDeadline: advDeadline,
      maxSlots: data.maxSlots,
      capPerCollege: data.capPerCollege,
      format: data.format,
      sponsorOpen: data.sponsorOpen,
      eligibilityRules: data.eligibilityRules,
      qualificationRules: data.qualificationRules,
      prizes: data.prizes,
      proofRequirements: data.proofRequirements,
      isApproved,
      status: 'REGISTRATION_OPEN',
    },
    include: { game: true },
  });

  if (tournament.isApproved) {
    notifySubscribersOfTournament(tournament).catch((err) =>
      console.error('[NewsletterBroadcastError]', err)
    );
  }

  return res.status(201).json({ tournament });
});

// Change published schedule dates (PDF §4.5: requires reason, change log, notifies affected colleges)
router.patch(
  '/tournaments/:id/schedule',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.SEASON_PLAN_PUBLISH_CHANGE),
  async (req, res) => {
    const { startDate, endDate, reason } = req.body;
    if (!reason || String(reason).trim().length < 5) {
      return res.status(400).json({ error: 'A written reason is required to change published dates.' });
    }
    const existing = await prisma.tournament.findUnique({
      where: { id: req.params.id },
      include: { entries: { select: { collegeId: true } } },
    });
    if (!existing) return res.status(404).json({ error: 'Tournament not found' });

    const newStart = new Date(startDate);
    if (existing.entries.length > 0 && newStart < existing.registrationStart && !req.body.newNoticeIssued) {
      return res.status(400).json({
        error:
          'Dates of tournaments with existing entries cannot move earlier than the registration window without issuing a new notice.',
      });
    }

    const newEnd = new Date(endDate);
    const [updated] = await prisma.$transaction([
      prisma.tournament.update({
        where: { id: existing.id },
        data: { startDate: newStart, endDate: newEnd },
      }),
      prisma.tournamentScheduleLog.create({
        data: {
          tournamentId: existing.id,
          changedByUserId: req.user!.id,
          previousStart: existing.startDate,
          previousEnd: existing.endDate,
          newStart,
          newEnd,
          reason,
        },
      }),
    ]);

    const affectedColleges = Array.from(new Set(existing.entries.map((e) => e.collegeId)));
    if (affectedColleges.length > 0) {
      await notifyCollegeAdmins(
        affectedColleges,
        `Schedule Updated: ${existing.name}`,
        `Dates moved to ${newStart.toDateString()} - ${newEnd.toDateString()}. Reason: ${reason}`,
        'SCHEDULE_CHANGE',
        '/college-admin/entries'
      );
    }

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: 'TOURNAMENT_SCHEDULE_CHANGED',
      entityType: 'Tournament',
      entityId: existing.id,
      beforeValue: { startDate: existing.startDate, endDate: existing.endDate },
      afterValue: { startDate: newStart, endDate: newEnd },
      reason,
      ipAddress: req.ip,
    });

    return res.json({ tournament: updated });
  }
);

router.post(
  '/tournaments/:id/cancel',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.SEASON_PLAN_PUBLISH_CHANGE),
  async (req, res) => {
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 5) return res.status(400).json({ error: 'Cancellation reason required' });
    const updated = await prisma.tournament.update({
      where: { id: req.params.id },
      data: { isCancelled: true, cancelReason: reason, status: 'CANCELLED' },
    });
    return res.json({ tournament: updated });
  }
);

router.patch(
  '/tournaments/:id/poster',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.SEASON_PLAN_PUBLISH_CHANGE),
  async (req, res) => {
    const bannerUrl = req.body?.bannerUrl ? String(req.body.bannerUrl).trim() : null;
    const updated = await prisma.tournament.update({
      where: { id: req.params.id },
      data: { bannerUrl },
    });
    return res.json({ tournament: updated });
  }
);

// College Admin enters a team (enforces §4.6 renewal_due block + capPerCollege + roster checks)
router.post(
  '/tournaments/:id/entries',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.ENTRY_SUBMIT_OWN_COLLEGE),
  async (req, res) => {
    const tournament = await prisma.tournament.findUnique({ where: { id: req.params.id } });
    if (!tournament || tournament.isCancelled) {
      return res.status(404).json({ error: 'Tournament unavailable' });
    }
    const { teamId } = req.body;
    const team = await prisma.team.findUnique({ where: { id: teamId }, include: { college: true } });
    if (!team) return res.status(404).json({ error: 'Team not found' });
    if (!assertCollegeOwnership(req, team.collegeId)) {
      return res.status(403).json({ error: 'Cannot enter another college’s team' });
    }

    if (team.college.status !== 'APPROVED') {
      return res.status(403).json({
        error: `College status is ${team.college.status}. Only APPROVED colleges may enter tournaments.`,
      });
    }

    if (tournament.seasonId) {
      const confirmed = await prisma.collegeSeasonConfirmation.findUnique({
        where: { collegeId_seasonId: { collegeId: team.collegeId, seasonId: tournament.seasonId } },
      });
      if (!confirmed) {
        return res.status(403).json({
          error: 'Confirm your college participation for this season before entering tournaments.',
        });
      }
    }

    const existingCollegeEntries = await prisma.tournamentEntry.count({
      where: {
        tournamentId: tournament.id,
        collegeId: team.collegeId,
        status: { notIn: ['WITHDRAWN', 'REJECTED'] },
      },
    });
    if (existingCollegeEntries >= tournament.capPerCollege) {
      return res.status(400).json({
        error: `College entry cap (${tournament.capPerCollege}) reached for this tournament.`,
      });
    }

    const entry = await prisma.tournamentEntry.create({
      data: {
        tournamentId: tournament.id,
        collegeId: team.collegeId,
        teamId: team.id,
        status: 'PENDING',
      },
    });

    await notifyAllSuperAdmins(
      'New Tournament Entry Pending',
      `${team.college.name} entered team "${team.name}" into ${tournament.name}.`,
      'TOURNAMENT_ENTRY',
      '/super-admin/tournaments'
    );

    return res.status(201).json({ entry });
  }
);

router.post('/entries/:entryId/decision', authenticate, requireAdminTotp, async (req, res) => {
  const { status, seed, decisionNote } = req.body;
  const entry = await prisma.tournamentEntry.findUnique({
    where: { id: req.params.entryId },
    include: { tournament: true },
  });
  if (!entry) return res.status(404).json({ error: 'Entry not found' });

  const isSuper = req.user!.role === 'SUPER_ADMIN';
  const collegeAllowedStatuses = ['WITHDRAWN', 'QUALIFIED_ACCEPTED', 'QUALIFIED_DECLINED'];
  if (!isSuper) {
    if (!assertCollegeOwnership(req, entry.collegeId)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (!collegeAllowedStatuses.includes(status)) {
      return res.status(403).json({ error: 'Only Super Admin can approve or reject tournament entries.' });
    }
  }

  const updated = await prisma.tournamentEntry.update({
    where: { id: entry.id },
    data: { status, ...(seed !== undefined ? { seed: Number(seed) } : {}), decisionNote },
  });

  return res.json({ entry: updated });
});

// Seed bracket & generate first-round matches (PDF §3.2)
router.post(
  '/tournaments/:id/seed',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN),
  async (req, res) => {
    const entries = await prisma.tournamentEntry.findMany({
      where: {
        tournamentId: req.params.id,
        status: { in: ['APPROVED', 'QUALIFIED_ACCEPTED'] },
      },
      orderBy: [{ seed: 'asc' }, { createdAt: 'asc' }],
    });

    const createdMatches = [];
    for (let i = 0; i < entries.length; i += 2) {
      const a = entries[i];
      const b = entries[i + 1];
      const match = await prisma.match.create({
        data: {
          tournamentId: req.params.id,
          roundNumber: 1,
          matchNumber: Math.floor(i / 2) + 1,
          bracketSlot: `R1-M${Math.floor(i / 2) + 1}`,
          teamAId: a.teamId,
          teamBId: b ? b.teamId : null,
          status: b ? 'SCHEDULED' : 'COMPLETED',
          winnerTeamId: b ? null : a.teamId,
        },
      });
      createdMatches.push(match);
    }

    emitBracketUpdate(req.params.id, { action: 'SEEDED', matches: createdMatches });
    return res.status(201).json({ matches: createdMatches });
  }
);

// Score entry (PDF §2.6: College Admin campus-only, cannot approve above campus or edit locked scores)
router.post('/matches/:matchId/score', authenticate, requireAdminTotp, async (req, res) => {
  const match = await prisma.match.findUnique({
    where: { id: req.params.matchId },
    include: { tournament: true },
  });
  if (!match) return res.status(404).json({ error: 'Match not found' });
  if (match.status === 'LOCKED') {
    return res.status(409).json({
      error: 'Score is locked. Locked scores require a Four-Eyes correction request approved by a second Super Admin.',
    });
  }

  const isSuper = req.user!.role === 'SUPER_ADMIN';
  if (!isSuper) {
    if (match.tournament.level !== 'CAMPUS' || match.tournament.hostCollegeId !== req.user!.collegeId) {
      return res.status(403).json({
        error: 'College admins can only enter scores for their own campus-level matches.',
      });
    }
  } else if (match.conflictUserIds.includes(req.user!.id)) {
    return res.status(403).json({
      error: 'Conflict-of-interest safeguard: hand this approval to another Super Admin.',
    });
  }

  const { teamAScore, teamBScore, winnerTeamId, playerStats, lockImmediately } = req.body;
  const updated = await prisma.match.update({
    where: { id: match.id },
    data: {
      teamAScore: Number(teamAScore),
      teamBScore: Number(teamBScore),
      winnerTeamId: winnerTeamId || null,
      playerStats: playerStats || match.playerStats,
      status: isSuper && lockImmediately ? 'LOCKED' : 'COMPLETED',
      lockedAt: isSuper && lockImmediately ? new Date() : null,
      approvedByUserId: isSuper ? req.user!.id : null,
    },
  });

  emitBracketUpdate(match.tournamentId, { action: 'SCORE_UPDATED', match: updated });
  return res.json({ match: updated });
});

// Four-Eyes Rule: Propose locked score edit (PDF §3.3 & §5)
router.post(
  '/matches/:matchId/correction-requests',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.SCORE_EDIT_LOCKED_PROPOSE),
  async (req, res) => {
    const parsed = lockedScoreProposalSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const match = await prisma.match.findUnique({ where: { id: req.params.matchId } });
    if (!match) return res.status(404).json({ error: 'Match not found' });

    const proposal = await prisma.scoreCorrectionRequest.create({
      data: {
        matchId: match.id,
        proposedByUserId: req.user!.id,
        proposedTeamAScore: parsed.data.proposedTeamAScore,
        proposedTeamBScore: parsed.data.proposedTeamBScore,
        proposedWinnerTeamId: parsed.data.proposedWinnerTeamId ?? match.winnerTeamId,
        reason: parsed.data.reason,
      },
    });

    await notifyAllSuperAdmins(
      'Four-Eyes Score Correction Pending',
      `A locked score edit was proposed for match ${match.bracketSlot || match.id}. A second Super Admin must review.`,
      'SCORE_CORRECTION',
      '/super-admin/tournaments'
    );

    return res.status(201).json({ proposal });
  }
);

// Four-Eyes Rule: Second distinct Super Admin approves locked score edit (PDF §3.3)
router.post(
  '/correction-requests/:reqId/approve',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.SCORE_EDIT_LOCKED_APPROVE),
  async (req, res) => {
    const proposal = await prisma.scoreCorrectionRequest.findUnique({
      where: { id: req.params.reqId },
      include: { match: true },
    });
    if (!proposal) return res.status(404).json({ error: 'Correction request not found' });
    if (proposal.status !== 'PENDING_SECOND_ADMIN') {
      return res.status(409).json({ error: 'Correction request already resolved' });
    }
    if (proposal.proposedByUserId === req.user!.id) {
      return res.status(403).json({
        error: 'Four-Eyes Rule violation: A second distinct Super Admin must approve locked score edits.',
      });
    }

    const approve = Boolean(req.body.approve ?? true);
    const decisionNote = String(req.body.decisionNote || '');

    if (!approve) {
      const rejected = await prisma.scoreCorrectionRequest.update({
        where: { id: proposal.id },
        data: {
          status: 'REJECTED',
          approvedByUserId: req.user!.id,
          decisionNote,
          resolvedAt: new Date(),
        },
      });
      return res.json({ proposal: rejected });
    }

    const beforeScore = {
      teamAScore: proposal.match.teamAScore,
      teamBScore: proposal.match.teamBScore,
      winnerTeamId: proposal.match.winnerTeamId,
    };

    const [updatedProposal, updatedMatch] = await prisma.$transaction([
      prisma.scoreCorrectionRequest.update({
        where: { id: proposal.id },
        data: {
          status: 'APPROVED',
          approvedByUserId: req.user!.id,
          decisionNote,
          resolvedAt: new Date(),
        },
      }),
      prisma.match.update({
        where: { id: proposal.matchId },
        data: {
          teamAScore: proposal.proposedTeamAScore,
          teamBScore: proposal.proposedTeamBScore,
          winnerTeamId: proposal.proposedWinnerTeamId,
        },
      }),
    ]);

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: 'LOCKED_SCORE_CORRECTED_FOUR_EYES',
      entityType: 'Match',
      entityId: proposal.matchId,
      beforeValue: beforeScore,
      afterValue: {
        teamAScore: updatedMatch.teamAScore,
        teamBScore: updatedMatch.teamBScore,
        winnerTeamId: updatedMatch.winnerTeamId,
        proposedByUserId: proposal.proposedByUserId,
      },
      reason: proposal.reason,
      ipAddress: req.ip,
    });

    emitBracketUpdate(updatedMatch.tournamentId, { action: 'SCORE_CORRECTED', match: updatedMatch });
    return res.json({ proposal: updatedProposal, match: updatedMatch });
  }
);

// Disputes (PDF §2.5 & §3.2)
router.get('/disputes', authenticate, requireAdminTotp, async (req, res) => {
  const isSuper = req.user!.role === 'SUPER_ADMIN';
  const disputes = await prisma.dispute.findMany({
    where: isSuper ? {} : { collegeId: req.user!.collegeId || '__none__' },
    include: {
      match: { include: { tournament: { select: { id: true, name: true, level: true } } } },
      raisedBy: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ disputes });
});

router.post(
  '/disputes',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.DISPUTE_OWN_COLLEGE),
  async (req, res) => {
    const { matchId, summary } = req.body;
    if (!matchId || !summary) return res.status(400).json({ error: 'matchId and summary required' });

    const dispute = await prisma.dispute.create({
      data: {
        matchId,
        raisedByUserId: req.user!.id,
        collegeId: req.user!.collegeId || 'SUPER_ADMIN',
        summary,
      },
    });

    await notifyAllSuperAdmins(
      'New Match Dispute Raised',
      `Dispute raised for match ${matchId}: ${summary}`,
      'DISPUTE',
      '/super-admin/disputes'
    );

    return res.status(201).json({ dispute });
  }
);

router.post(
  '/disputes/:id/rule',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.DISPUTE_RULE_ALL),
  async (req, res) => {
    const { status, ruling, penaltyApplied } = req.body;
    const dispute = await prisma.dispute.update({
      where: { id: req.params.id },
      data: {
        status: status || 'RESOLVED',
        ruling,
        penaltyApplied: penaltyApplied || null,
        ruledByUserId: req.user!.id,
      },
    });

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: 'DISPUTE_RULED',
      entityType: 'Dispute',
      entityId: dispute.id,
      afterValue: { status: dispute.status, ruling, penaltyApplied },
      reason: ruling,
      ipAddress: req.ip,
    });

    return res.json({ dispute });
  }
);

export default router;

import { Router } from 'express';
import {
  DEFAULT_OPEN_DECISIONS,
  lockedScoreProposalSchema,
  PERMISSIONS,
  seasonCreateSchema,
  tournamentCreateSchema,
} from '../shared';
import { prisma } from '../lib/prisma';
import { cacheDelPrefix, cacheGetOrSet } from '../lib/cache';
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
  notifyTeamsParticipantsAndAdmins,
  notifyUserById,
} from '../services/notifications.service';
import {
  allocateTeamsToGroups,
  buildGroupNames,
  computeGroupStandings,
  generateRoundRobinPairings,
  GroupAllocationMethod,
  orderQualifiersForKnockout,
  ScoringRules,
  TieBreakerRule,
} from '../services/tournament-engine.service';
import {
  generateKnockoutBracketTx,
  syncAfterMatchVerifiedTx,
} from '../services/bracket-engine.service';
import { recordOutboxEventTx } from '../events/outbox.service';
import { triggerOutboxDrain } from '../events/event-processor';

const router = Router();

// ==============================================================================
// GAMES & TOURNAMENT TEMPLATES (PDF §3.2)
// ==============================================================================
router.get('/games', async (_req, res) => {
  const payload = await cacheGetOrSet('pub:games', 120, async () => {
    const games = await prisma.game.findMany({
      include: { templates: true },
      orderBy: { name: 'asc' },
    });
    return { games };
  });
  res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=300');
  return res.json(payload);
});

router.get('/games/:id/config', async (req, res) => {
  const game = await prisma.game.findUnique({
    where: { id: req.params.id },
    select: {
      id: true,
      slug: true,
      name: true,
      shortCode: true,
      logoUrl: true,
      bannerUrl: true,
      teamSize: true,
      substitutesCount: true,
      inGameRoles: true,
      statFields: true,
      mapsAndModes: true,
      formats: true,
      matchModes: true,
      defaultFormat: true,
      supportsGroupStage: true,
      supportsKnockout: true,
      scoringConfig: true,
      isRetired: true,
    },
  });
  if (!game) return res.status(404).json({ error: 'Game not found' });
  return res.json({ game });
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
      matchModes,
      defaultFormat,
      supportsGroupStage,
      supportsKnockout,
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
        substitutesCount: Number(substitutesCount ?? 2),
        inGameRoles: inGameRoles || [],
        statFields: statFields || [],
        mapsAndModes: mapsAndModes || [],
        formats: formats || ['SINGLE_ELIMINATION'],
        matchModes: matchModes || ['HEAD_TO_HEAD'],
        defaultFormat: defaultFormat || 'SINGLE_ELIMINATION',
        supportsGroupStage: supportsGroupStage !== undefined ? Boolean(supportsGroupStage) : true,
        supportsKnockout: supportsKnockout !== undefined ? Boolean(supportsKnockout) : true,
        scoringConfig: scoringConfig || {},
        rulesMarkdown: rulesMarkdown || '',
      },
    });
    cacheDelPrefix('pub:').catch(() => {});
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
      'matchModes',
      'defaultFormat',
      'supportsGroupStage',
      'supportsKnockout',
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
    cacheDelPrefix('pub:').catch(() => {});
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
      if (sourceTournaments.length > 0) {
        const shiftMs = shiftDays * 24 * 60 * 60 * 1000;
        await prisma.tournament.createMany({
          data: sourceTournaments.map((t) => ({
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
          })),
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
      matchMode: req.body?.matchMode || 'HEAD_TO_HEAD',
      groupConfig: req.body?.groupConfig || undefined,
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
    cacheDelPrefix('pub:').catch(() => {});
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
    cacheDelPrefix('pub:').catch(() => {});
    return res.json({ tournament: updated });
  }
);

router.patch(
  '/tournaments/:id',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.SEASON_PLAN_PUBLISH_CHANGE),
  async (req, res) => {
    const existing = await prisma.tournament.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Tournament not found' });

    const data: Record<string, any> = {};
    const stringFields = [
      'name',
      'level',
      'type',
      'city',
      'state',
      'venueOrOnline',
      'format',
      'matchMode',
      'status',
      'bannerUrl',
    ] as const;
    for (const f of stringFields) {
      if (req.body?.[f] !== undefined) {
        data[f] = req.body[f] === null ? null : String(req.body[f]).trim();
      }
    }
    if (req.body?.maxSlots !== undefined) data.maxSlots = Math.max(2, Number(req.body.maxSlots));
    if (req.body?.capPerCollege !== undefined) data.capPerCollege = Math.max(1, Number(req.body.capPerCollege));
    if (req.body?.sponsorOpen !== undefined) data.sponsorOpen = Boolean(req.body.sponsorOpen);
    if (req.body?.prizes !== undefined) data.prizes = req.body.prizes;
    if (req.body?.eligibilityRules !== undefined) data.eligibilityRules = req.body.eligibilityRules;
    if (req.body?.qualificationRules !== undefined) data.qualificationRules = req.body.qualificationRules;
    for (const df of ['startDate', 'endDate', 'registrationStart', 'registrationEnd', 'rosterLockAt'] as const) {
      if (req.body?.[df]) data[df] = new Date(req.body[df]);
    }

    const updated = await prisma.tournament.update({
      where: { id: existing.id },
      data,
      include: { game: true },
    });

    cacheDelPrefix('pub:').catch(() => {});
    emitBracketUpdate(existing.id, { action: 'TOURNAMENT_UPDATED', tournament: updated });

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: 'TOURNAMENT_UPDATED',
      entityType: 'Tournament',
      entityId: existing.id,
      afterValue: data,
      ipAddress: req.ip,
    });

    return res.json({ tournament: updated });
  }
);

router.post(
  '/tournaments/:id/matches',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN),
  async (req, res) => {
    const tournament = await prisma.tournament.findUnique({ where: { id: req.params.id } });
    if (!tournament) return res.status(404).json({ error: 'Tournament not found' });

    const {
      stageId,
      groupId,
      bracketType = 'WINNERS',
      roundNumber = 1,
      matchNumber,
      bracketSlot,
      teamAId,
      teamBId,
      scheduledAt,
    } = req.body || {};

    if (teamAId && teamBId && teamAId === teamBId) {
      return res.status(400).json({ error: 'Team A and Team B cannot be the same team.' });
    }

    const rNum = Math.max(1, Number(roundNumber || 1));
    let mNum = matchNumber ? Math.max(1, Number(matchNumber)) : 1;
    if (!matchNumber) {
      const count = await prisma.match.count({
        where: {
          tournamentId: tournament.id,
          roundNumber: rNum,
          ...(groupId ? { groupId: String(groupId) } : { groupId: null }),
        },
      });
      mNum = count + 1;
    }

    const match = await prisma.match.create({
      data: {
        tournamentId: tournament.id,
        stageId: stageId ? String(stageId) : null,
        groupId: groupId ? String(groupId) : null,
        bracketType: String(bracketType || 'WINNERS'),
        roundNumber: rNum,
        matchNumber: mNum,
        bracketSlot: bracketSlot ? String(bracketSlot).trim() : `R${rNum}-M${mNum}`,
        teamAId: teamAId ? String(teamAId) : null,
        teamBId: teamBId ? String(teamBId) : null,
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        status: 'SCHEDULED',
      },
      include: {
        teamA: { select: { id: true, name: true } },
        teamB: { select: { id: true, name: true } },
      },
    });

    cacheDelPrefix('pub:').catch(() => {});
    emitBracketUpdate(tournament.id, { action: 'MATCH_CREATED', match });

    return res.status(201).json({ match });
  }
);

// College Admin enters a team (enforces §4.6 renewal_due block + capPerCollege + roster checks)
router.post(
  '/tournaments/:id/entries',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.ENTRY_SUBMIT_OWN_COLLEGE),
  async (req, res) => {
    const tournament = await prisma.tournament.findUnique({
      where: { id: req.params.id },
      include: { game: true },
    });
    if (!tournament || tournament.isCancelled) {
      return res.status(404).json({ error: 'Tournament unavailable' });
    }
    const { teamId } = req.body;
    const team = await prisma.team.findUnique({
      where: { id: teamId },
      include: { college: true, members: true },
    });
    if (!team) return res.status(404).json({ error: 'Team not found' });
    if (!assertCollegeOwnership(req, team.collegeId)) {
      return res.status(403).json({ error: 'Cannot enter another college’s team' });
    }

    if (team.college.status !== 'APPROVED') {
      return res.status(403).json({
        error: `College status is ${team.college.status}. Only APPROVED colleges may enter tournaments.`,
      });
    }
    if (team.gameId !== tournament.gameId) {
      return res.status(400).json({
        error: `Team game does not match tournament game (${tournament.game.name}).`,
      });
    }

    // Roster validation against Game configuration
    const activeMembers = team.members.filter((m) => m.status === 'ACTIVE' || m.status === 'SUBSTITUTE');
    const playerIds = activeMembers.map((m) => m.playerId);
    if (new Set(playerIds).size !== playerIds.length) {
      return res.status(400).json({ error: 'Duplicate players detected in team roster.' });
    }
    const starters = activeMembers.filter((m) => m.slotType !== 'SUBSTITUTE');
    const subs = activeMembers.filter((m) => m.slotType === 'SUBSTITUTE');
    if (starters.length !== tournament.game.teamSize) {
      return res.status(400).json({
        error: `Roster requires exactly ${tournament.game.teamSize} starter(s) for ${tournament.game.name} (found ${starters.length}).`,
      });
    }
    if (subs.length > tournament.game.substitutesCount) {
      return res.status(400).json({
        error: `Roster exceeds maximum ${tournament.game.substitutesCount} substitute(s) for ${tournament.game.name}.`,
      });
    }
    if (!team.leaderPlayerId && starters.length > 1) {
      return res.status(400).json({ error: 'Team must have a designated team leader.' });
    }

    // Prevent conflicting player registrations across teams in the same tournament
    if (playerIds.length > 0) {
      const conflictingEntries = await prisma.tournamentEntry.findFirst({
        where: {
          tournamentId: tournament.id,
          teamId: { not: team.id },
          status: { notIn: ['WITHDRAWN', 'REJECTED'] },
          team: {
            members: { some: { playerId: { in: playerIds } } },
          },
        },
        include: { team: { select: { name: true } } },
      });
      if (conflictingEntries) {
        return res.status(409).json({
          error: `One or more players are already registered in this tournament with team "${conflictingEntries.team.name}".`,
        });
      }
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

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.tournamentEntry.update({
      where: { id: entry.id },
      data: { status, ...(seed !== undefined ? { seed: Number(seed) } : {}), decisionNote },
    });
    return row;
  });

  await notifyTeamsParticipantsAndAdmins([entry.teamId], {
    title: `Tournament Entry ${status}: ${entry.tournament.name}`,
    message: `Your team entry for "${entry.tournament.name}" has been updated to ${status}.${decisionNote ? ` Note: ${decisionNote}` : ''}`,
    category: 'TOURNAMENT_ENTRY',
    link: `/tournaments/${entry.tournamentId}`,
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

    const matchPayloads = [];
    for (let i = 0; i < entries.length; i += 2) {
      const a = entries[i];
      const b = entries[i + 1];
      matchPayloads.push({
        tournamentId: req.params.id,
        roundNumber: 1,
        matchNumber: Math.floor(i / 2) + 1,
        bracketSlot: `R1-M${Math.floor(i / 2) + 1}`,
        teamAId: a.teamId,
        teamBId: b ? b.teamId : null,
        status: (b ? 'SCHEDULED' : 'COMPLETED') as any,
        winnerTeamId: b ? null : a.teamId,
      });
    }

    const createdMatches =
      matchPayloads.length > 0 ? await prisma.match.createManyAndReturn({ data: matchPayloads }) : [];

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
  if (match.status === 'LOCKED' || match.status === 'COMPLETED') {
    return res.status(409).json({
      error: 'Completed or locked scores cannot be edited directly. Submit a Four-Eyes correction request.',
    });
  }

  const isSuper = req.user!.role === 'SUPER_ADMIN';
  if (!isSuper) {
    if (match.tournament.level !== 'CAMPUS' || match.tournament.hostCollegeId !== req.user!.collegeId) {
      return res.status(403).json({
        error: 'College admins can only enter scores for their own campus-level matches.',
      });
    }
  } else if (Array.isArray(match.conflictUserIds) && match.conflictUserIds.includes(req.user!.id)) {
    return res.status(403).json({
      error: 'Conflict-of-interest safeguard: hand this approval to another Super Admin.',
    });
  }

  const { teamAScore, teamBScore, winnerTeamId, playerStats, lockImmediately } = req.body;
  const numA = Number(teamAScore);
  const numB = Number(teamBScore);
  const resolvedWinnerId =
    winnerTeamId ||
    (numA > numB ? match.teamAId : numB > numA ? match.teamBId : null);

  if (
    match.tournament.matchMode !== 'MULTI_TEAM' &&
    resolvedWinnerId &&
    resolvedWinnerId !== match.teamAId &&
    resolvedWinnerId !== match.teamBId
  ) {
    return res.status(400).json({
      error: 'winnerTeamId must be one of the participating teams in this match.',
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
      await tx.match.update({
        where: { id: match.id },
        data: {
          teamAScore: numA,
          teamBScore: numB,
          winnerTeamId: resolvedWinnerId || null,
          playerStats: playerStats || match.playerStats,
          status: isSuper && lockImmediately ? 'LOCKED' : 'COMPLETED',
          lockedAt: isSuper && lockImmediately ? new Date() : null,
          approvedByUserId: isSuper ? req.user!.id : null,
        },
      });
      await syncAfterMatchVerifiedTx(tx, match.id);
      await recordOutboxEventTx(tx, {
        eventType: 'match.result_verified',
        entityType: 'Match',
        entityId: match.id,
        correlationId: (req as any).requestId || null,
        payload: {
          tournamentId: match.tournamentId,
          matchId: match.id,
          groupId: match.groupId,
          teamAScore: numA,
          teamBScore: numB,
          winnerTeamId: resolvedWinnerId || null,
        },
      });
      return tx.match.findUniqueOrThrow({ where: { id: match.id } });
    });

    triggerOutboxDrain();
    cacheDelPrefix('pub:').catch(() => {});
  emitBracketUpdate(match.tournamentId, { action: 'SCORE_UPDATED', match: updated });

  const matchTeamIds = [updated.teamAId, updated.teamBId].filter(Boolean) as string[];
  notifyTeamsParticipantsAndAdmins(matchTeamIds, {
    title: `Match Result Recorded: ${match.tournament.name}`,
    message: `Match ${updated.bracketSlot || updated.id} score recorded (${updated.teamAScore ?? 0} - ${updated.teamBScore ?? 0}).`,
    category: 'MATCH_RESULT',
    link: `/tournaments/${match.tournamentId}`,
  }).catch((err) => console.error('Match result notify failed:', err));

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

    const { updatedProposal, updatedMatch } = await prisma.$transaction(async (tx) => {
      const savedProposal = await tx.scoreCorrectionRequest.update({
        where: { id: proposal.id },
        data: {
          status: 'APPROVED',
          approvedByUserId: req.user!.id,
          decisionNote,
          resolvedAt: new Date(),
        },
      });
      const savedMatch = await tx.match.update({
        where: { id: proposal.matchId },
        data: {
          teamAScore: proposal.proposedTeamAScore,
          teamBScore: proposal.proposedTeamBScore,
          winnerTeamId: proposal.proposedWinnerTeamId,
        },
      });
      await syncAfterMatchVerifiedTx(tx, savedMatch.id);
      await recordOutboxEventTx(tx, {
        eventType: 'match.result_corrected',
        entityType: 'Match',
        entityId: savedMatch.id,
        correlationId: (req as any).requestId || null,
        payload: {
          tournamentId: savedMatch.tournamentId,
          matchId: savedMatch.id,
          groupId: savedMatch.groupId,
          teamAScore: savedMatch.teamAScore,
          teamBScore: savedMatch.teamBScore,
          winnerTeamId: savedMatch.winnerTeamId,
        },
      });
      return { updatedProposal: savedProposal, updatedMatch: savedMatch };
    });

    triggerOutboxDrain();
    cacheDelPrefix('pub:').catch(() => {});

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

    notifyUserById(proposal.proposedByUserId, {
      title: 'Score Correction Approved',
      message: `Your locked score correction for match ${updatedMatch.bracketSlot || updatedMatch.id} was approved (${updatedMatch.teamAScore ?? 0} - ${updatedMatch.teamBScore ?? 0}).`,
      category: 'SCORE_CORRECTION',
      link: `/tournaments/${updatedMatch.tournamentId}`,
    }).catch((err) => console.error('Correction proposer notify failed:', err));

    const correctedTeamIds = [updatedMatch.teamAId, updatedMatch.teamBId].filter(Boolean) as string[];
    notifyTeamsParticipantsAndAdmins(correctedTeamIds, {
      title: 'Match Score Corrected',
      message: `Match ${updatedMatch.bracketSlot || updatedMatch.id} score was corrected under Four-Eyes approval to ${updatedMatch.teamAScore ?? 0} - ${updatedMatch.teamBScore ?? 0}.`,
      category: 'SCORE_CORRECTION',
      link: `/tournaments/${updatedMatch.tournamentId}`,
    }).catch((err) => console.error('Correction teams notify failed:', err));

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

    const match = await prisma.match.findUnique({
      where: { id: String(matchId) },
      include: {
        tournament: { select: { id: true, hostCollegeId: true } },
        teamA: { select: { collegeId: true } },
        teamB: { select: { collegeId: true } },
      },
    });
    if (!match) return res.status(404).json({ error: 'Match not found' });

    const isSuper = req.user!.role === 'SUPER_ADMIN';
    if (!isSuper) {
      const userCollegeId = req.user!.collegeId;
      const belongsToCollege =
        Boolean(userCollegeId) &&
        (match.tournament.hostCollegeId === userCollegeId ||
          match.teamA?.collegeId === userCollegeId ||
          match.teamB?.collegeId === userCollegeId);
      if (!belongsToCollege) {
        return res.status(403).json({
          error: 'Forbidden: you can only raise disputes for matches involving your college.',
        });
      }
    }

    const dispute = await prisma.dispute.create({
      data: {
        matchId: match.id,
        raisedByUserId: req.user!.id,
        collegeId: req.user!.collegeId || match.tournament.hostCollegeId || 'SUPER_ADMIN',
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

    await notifyUserById(dispute.raisedByUserId, {
      title: `Dispute ${dispute.status}: Ruling Issued`,
      message: `Your dispute has been marked ${dispute.status}.${ruling ? ` Ruling: ${ruling}` : ''}${penaltyApplied ? ` Penalty: ${penaltyApplied}` : ''}`,
      category: 'DISPUTE_RULING',
      link: '/dashboard',
    });

    return res.json({ dispute });
  }
);

// ==============================================================================
// MULTI-STAGE TOURNAMENTS & PER-STAGE QUALIFICATION
// ==============================================================================
router.get('/tournaments/:id/stages', authenticate, async (req, res) => {
  const stages = await prisma.tournamentStage.findMany({
    where: { tournamentId: req.params.id },
    orderBy: { order: 'asc' },
    include: {
      teams: {
        include: {
          team: { include: { college: { select: { id: true, name: true, city: true } } } },
        },
        orderBy: [{ seed: 'asc' }, { points: 'desc' }, { wins: 'desc' }, { createdAt: 'asc' }],
      },
      matches: {
        include: {
          teamA: { select: { id: true, name: true } },
          teamB: { select: { id: true, name: true } },
          winnerTeam: { select: { id: true, name: true } },
        },
        orderBy: [{ roundNumber: 'asc' }, { matchNumber: 'asc' }],
      },
    },
  });
  return res.json({ stages });
});

router.post(
  '/tournaments/:id/stages',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN),
  async (req, res) => {
    const name = String(req.body?.name || '').trim();
    if (name.length < 2) {
      return res.status(400).json({ error: 'Stage name is required (min 2 characters).' });
    }
    const existingCount = await prisma.tournamentStage.count({
      where: { tournamentId: req.params.id },
    });
    const order = Number(req.body?.order || existingCount + 1);
    const format = String(req.body?.format || 'SINGLE_ELIMINATION');
    const qualifyCount = Math.max(1, Number(req.body?.qualifyCount || 8));

    const stage = await prisma.tournamentStage.create({
      data: {
        tournamentId: req.params.id,
        name,
        order,
        format,
        qualifyCount,
        status: 'UPCOMING',
      },
    });
    return res.status(201).json({ stage });
  }
);

router.patch(
  '/tournaments/:id/stages/:stageId',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN),
  async (req, res) => {
    const data: Record<string, any> = {};
    if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) {
      data.name = req.body.name.trim();
    }
    if (req.body?.order !== undefined) data.order = Number(req.body.order);
    if (typeof req.body?.format === 'string') data.format = req.body.format;
    if (req.body?.qualifyCount !== undefined) data.qualifyCount = Math.max(1, Number(req.body.qualifyCount));
    if (typeof req.body?.status === 'string') data.status = req.body.status;

    const stage = await prisma.tournamentStage.update({
      where: { id: req.params.stageId },
      data,
    });
    return res.json({ stage });
  }
);

router.delete(
  '/tournaments/:id/stages/:stageId',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN),
  async (req, res) => {
    await prisma.tournamentStage.delete({ where: { id: req.params.stageId } });
    return res.json({ deleted: true });
  }
);

router.post(
  '/tournaments/:id/stages/:stageId/teams',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN),
  async (req, res) => {
    const { mode = 'FROM_ENTRIES', sourceStageId, teamIds = [] } = req.body || {};
    const stage = await prisma.tournamentStage.findUnique({
      where: { id: req.params.stageId },
    });
    if (!stage || stage.tournamentId !== req.params.id) {
      return res.status(404).json({ error: 'Stage not found for this tournament' });
    }

    let selectedTeamIds: string[] = [];
    let qualifiedFromStageId: string | null = null;

    if (mode === 'FROM_ENTRIES') {
      const entries = await prisma.tournamentEntry.findMany({
        where: { tournamentId: req.params.id, status: { in: ['APPROVED', 'QUALIFIED_ACCEPTED'] } },
        orderBy: [{ seed: 'asc' }, { createdAt: 'asc' }],
      });
      selectedTeamIds = entries.map((e) => e.teamId);
    } else if (mode === 'PROMOTE_FROM_STAGE') {
      if (!sourceStageId) {
        return res.status(400).json({ error: 'sourceStageId is required to promote qualifiers.' });
      }
      const sourceStage = await prisma.tournamentStage.findUnique({
        where: { id: sourceStageId },
        include: {
          teams: true,
          matches: { where: { status: { in: ['COMPLETED', 'LOCKED'] } } },
        },
      });
      if (!sourceStage) return res.status(404).json({ error: 'Source stage not found' });

      if (Array.isArray(teamIds) && teamIds.length > 0) {
        selectedTeamIds = teamIds;
      } else {
        const winCounts = new Map<string, number>();
        for (const m of sourceStage.matches) {
          if (m.winnerTeamId) {
            winCounts.set(m.winnerTeamId, (winCounts.get(m.winnerTeamId) || 0) + 1);
          }
        }
        const sorted = [...sourceStage.teams].sort((a, b) => {
          if (a.status === 'QUALIFIED' && b.status !== 'QUALIFIED') return -1;
          if (b.status === 'QUALIFIED' && a.status !== 'QUALIFIED') return 1;
          const bScore = (winCounts.get(b.teamId) || 0) + b.wins + b.points;
          const aScore = (winCounts.get(a.teamId) || 0) + a.wins + a.points;
          return bScore - aScore;
        });
        selectedTeamIds = sorted.slice(0, sourceStage.qualifyCount).map((t) => t.teamId);
      }

      await Promise.all([
        prisma.stageTeam.updateMany({
          where: { stageId: sourceStage.id, teamId: { in: selectedTeamIds } },
          data: { status: 'QUALIFIED' },
        }),
        prisma.stageTeam.updateMany({
          where: { stageId: sourceStage.id, teamId: { notIn: selectedTeamIds } },
          data: { status: 'ELIMINATED' },
        }),
        prisma.tournamentStage.update({
          where: { id: sourceStage.id },
          data: { status: 'COMPLETED' },
        }),
      ]);
      qualifiedFromStageId = sourceStage.id;

      const eliminatedTeamIds = sourceStage.teams
        .map((t) => t.teamId)
        .filter((tid) => !selectedTeamIds.includes(tid));

      notifyTeamsParticipantsAndAdmins(selectedTeamIds, {
        title: `Qualified for ${stage.name}!`,
        message: `Congratulations! Your team qualified from "${sourceStage.name}" and advanced to "${stage.name}".`,
        category: 'STAGE_QUALIFICATION',
        link: `/tournaments/${req.params.id}`,
      }).catch((err) => console.error('Stage qualification notify failed:', err));

      if (eliminatedTeamIds.length > 0) {
        notifyTeamsParticipantsAndAdmins(eliminatedTeamIds, {
          title: `Stage Completed: ${sourceStage.name}`,
          message: `"${sourceStage.name}" has concluded. Thank you for competing!`,
          category: 'STAGE_ELIMINATION',
          link: `/tournaments/${req.params.id}`,
        }).catch((err) => console.error('Stage elimination notify failed:', err));
      }
    } else if (mode === 'MANUAL') {
      selectedTeamIds = Array.isArray(teamIds) ? teamIds : [];
    }

    if (selectedTeamIds.length === 0) {
      return res.status(400).json({ error: 'No eligible teams found to add to this stage.' });
    }

    const added = await Promise.all(
      selectedTeamIds.map((tid, idx) =>
        prisma.stageTeam.upsert({
          where: { stageId_teamId: { stageId: stage.id, teamId: tid } },
          update: {
            seed: idx + 1,
            status: 'ACTIVE',
            ...(qualifiedFromStageId ? { qualifiedFromStageId } : {}),
          },
          create: {
            stageId: stage.id,
            teamId: tid,
            seed: idx + 1,
            status: 'ACTIVE',
            qualifiedFromStageId,
          },
        })
      )
    );

    return res.json({ count: added.length, teams: added });
  }
);

router.patch(
  '/tournaments/:id/stages/:stageId/teams/:stageTeamId',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN),
  async (req, res) => {
    const data: Record<string, any> = {};
    if (req.body?.seed !== undefined) data.seed = Number(req.body.seed);
    if (req.body?.groupName !== undefined) data.groupName = req.body.groupName || null;
    if (req.body?.played !== undefined) data.played = Number(req.body.played);
    if (req.body?.points !== undefined) data.points = Number(req.body.points);
    if (req.body?.wins !== undefined) data.wins = Number(req.body.wins);
    if (req.body?.draws !== undefined) data.draws = Number(req.body.draws);
    if (req.body?.losses !== undefined) data.losses = Number(req.body.losses);
    if (req.body?.scoreFor !== undefined) data.scoreFor = Number(req.body.scoreFor);
    if (req.body?.scoreAgainst !== undefined) data.scoreAgainst = Number(req.body.scoreAgainst);
    if (req.body?.rank !== undefined) data.rank = Number(req.body.rank);
    if (typeof req.body?.status === 'string') data.status = req.body.status;

    const updated = await prisma.stageTeam.update({
      where: { id: req.params.stageTeamId },
      data,
    });
    cacheDelPrefix('pub:').catch(() => {});
    emitBracketUpdate(req.params.id, { action: 'STANDINGS_UPDATED', stageTeam: updated });
    return res.json({ stageTeam: updated });
  }
);

router.post(
  '/tournaments/:id/stages/:stageId/seed-matches',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN),
  async (req, res) => {
    const stage = await prisma.tournamentStage.findUnique({
      where: { id: req.params.stageId },
      include: {
        teams: { orderBy: [{ seed: 'asc' }, { createdAt: 'asc' }] },
      },
    });
    if (!stage || stage.tournamentId !== req.params.id) {
      return res.status(404).json({ error: 'Stage not found' });
    }
    if (stage.teams.length < 2) {
      return res.status(400).json({ error: 'At least 2 teams must be in this stage to seed matches.' });
    }

    const existingMatches = await prisma.match.count({
      where: { stageId: stage.id },
    });
    if (existingMatches > 0) {
      return res.status(409).json({ error: 'Matches are already seeded for this stage.' });
    }

    const stageMatchPayloads = [];
    for (let i = 0; i < stage.teams.length; i += 2) {
      const a = stage.teams[i];
      const b = stage.teams[i + 1];
      stageMatchPayloads.push({
        tournamentId: stage.tournamentId,
        stageId: stage.id,
        roundNumber: 1,
        matchNumber: Math.floor(i / 2) + 1,
        bracketSlot: `${stage.name} • R1-M${Math.floor(i / 2) + 1}`,
        teamAId: a.teamId,
        teamBId: b ? b.teamId : null,
        status: (b ? 'SCHEDULED' : 'COMPLETED') as any,
        winnerTeamId: b ? null : a.teamId,
      });
    }

    const [created] = await Promise.all([
      prisma.match.createManyAndReturn({ data: stageMatchPayloads }),
      prisma.tournamentStage.update({
        where: { id: stage.id },
        data: { status: 'ACTIVE' },
      }),
    ]);

    emitBracketUpdate(stage.tournamentId, {
      action: 'STAGE_SEEDED',
      stageId: stage.id,
      matches: created.length,
    });

    notifyTeamsParticipantsAndAdmins(
      stage.teams.map((t) => t.teamId),
      {
        title: `Matches Seeded: ${stage.name}`,
        message: `Fixtures for "${stage.name}" (${created.length} match${created.length === 1 ? '' : 'es'}) are now live.`,
        category: 'STAGE_MATCHES_SEEDED',
        link: `/tournaments/${stage.tournamentId}`,
      }
    ).catch((err) => console.error('Stage seeded notify failed:', err));

    return res.status(201).json({ seededMatches: created.length, matches: created });
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// ADVANCED TOURNAMENT ENGINE: GROUPS, ROUND-ROBIN FIXTURES, STANDINGS & BRACKET
// ─────────────────────────────────────────────────────────────────────────────

function extractScoringAndTieBreakers(tournament: { groupConfig?: any }) {
  const cfg = (tournament.groupConfig as Record<string, any>) || {};
  const scoring: ScoringRules = {
    winPoints: Number(cfg.winPoints ?? 3),
    drawPoints: Number(cfg.drawPoints ?? 1),
    lossPoints: Number(cfg.lossPoints ?? 0),
  };
  const tieBreakers: TieBreakerRule[] = Array.isArray(cfg.tieBreakers) && cfg.tieBreakers.length > 0
    ? cfg.tieBreakers
    : ['POINTS', 'HEAD_TO_HEAD', 'SCORE_DIFF', 'SCORE_FOR'];
  return { scoring, tieBreakers, cfg };
}

router.get('/tournaments/:id/groups', async (req, res) => {
  const groups = await prisma.tournamentGroup.findMany({
    where: { tournamentId: req.params.id },
    orderBy: { order: 'asc' },
    include: {
      teams: {
        orderBy: [{ rank: 'asc' }, { points: 'desc' }, { seed: 'asc' }],
        include: {
          team: { select: { id: true, name: true, logoUrl: true } },
        },
      },
      matches: {
        orderBy: [{ roundNumber: 'asc' }, { matchNumber: 'asc' }],
        include: {
          teamA: { select: { id: true, name: true, logoUrl: true } },
          teamB: { select: { id: true, name: true, logoUrl: true } },
        },
      },
    },
  });
  return res.json({ groups });
});

router.post(
  '/tournaments/:id/groups/generate',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN),
  async (req, res) => {
    const tournament = await prisma.tournament.findUnique({
      where: { id: req.params.id },
      include: { game: true },
    });
    if (!tournament) return res.status(404).json({ error: 'Tournament not found' });

    const {
      numGroups = 4,
      namingPrefix = 'Group',
      allocationMethod = 'SNAKE',
      doubleRoundRobin = false,
      qualifyPerGroup = 2,
      winPoints = 3,
      drawPoints = 1,
      lossPoints = 0,
      tieBreakers = ['POINTS', 'HEAD_TO_HEAD', 'SCORE_DIFF', 'SCORE_FOR'],
      generateFixtures = true,
      stageId,
    } = req.body || {};

    const entries = await prisma.tournamentEntry.findMany({
      where: {
        tournamentId: tournament.id,
        status: { in: ['APPROVED', 'QUALIFIED_ACCEPTED'] },
      },
      orderBy: [{ seed: 'asc' }, { createdAt: 'asc' }],
    });

    if (entries.length < 2) {
      return res.status(400).json({ error: 'At least 2 approved teams are required to generate groups.' });
    }
    const groupCount = Math.max(1, Math.min(Number(numGroups), entries.length));
    const names = buildGroupNames(groupCount, namingPrefix);
    const allocated = allocateTeamsToGroups(
      entries.map((e, idx) => ({ teamId: e.teamId, seed: e.seed ?? idx + 1 })),
      groupCount,
      allocationMethod as GroupAllocationMethod
    );

    const result = await prisma.$transaction(async (tx) => {
      await tx.match.deleteMany({
        where: { tournamentId: tournament.id, groupId: { not: null } },
      });
      await tx.stageTeam.deleteMany({
        where: { group: { tournamentId: tournament.id } },
      });
      await tx.tournamentGroup.deleteMany({
        where: { tournamentId: tournament.id },
      });

      const targetStage =
        stageId ||
        (
          await tx.tournamentStage.create({
            data: {
              tournamentId: tournament.id,
              name: 'Group Stage',
              order: 1,
              stageType: 'GROUP_STAGE',
              status: 'ACTIVE',
              qualifyCount: groupCount * Number(qualifyPerGroup),
              config: {
                numGroups: groupCount,
                allocationMethod,
                doubleRoundRobin: Boolean(doubleRoundRobin),
                qualifyPerGroup: Number(qualifyPerGroup),
                winPoints: Number(winPoints),
                drawPoints: Number(drawPoints),
                lossPoints: Number(lossPoints),
                tieBreakers,
              },
            },
          })
        ).id;

      await tx.tournament.update({
        where: { id: tournament.id },
        data: {
          groupConfig: {
            numGroups: groupCount,
            allocationMethod,
            doubleRoundRobin: Boolean(doubleRoundRobin),
            qualifyPerGroup: Number(qualifyPerGroup),
            winPoints: Number(winPoints),
            drawPoints: Number(drawPoints),
            lossPoints: Number(lossPoints),
            tieBreakers,
          },
        },
      });

      const createdGroups = [];
      for (let i = 0; i < groupCount; i++) {
        const grp = await tx.tournamentGroup.create({
          data: {
            tournamentId: tournament.id,
            stageId: targetStage,
            code: names[i].code,
            name: names[i].name,
            order: i + 1,
            qualifyCount: Number(qualifyPerGroup),
          },
        });

        const groupTeams = allocated[i];
        if (groupTeams.length > 0) {
          await tx.stageTeam.createMany({
            data: groupTeams.map((t, idx) => ({
              stageId: targetStage,
              groupId: grp.id,
              teamId: t.teamId,
              seed: t.seed ?? idx + 1,
            })),
          });
        }

        if (generateFixtures && groupTeams.length >= 2) {
          const pairings = generateRoundRobinPairings(
            groupTeams.map((t) => t.teamId),
            Boolean(doubleRoundRobin)
          );
          if (pairings.length > 0) {
            await tx.match.createMany({
              data: pairings.map((p) => ({
                tournamentId: tournament.id,
                stageId: targetStage,
                groupId: grp.id,
                bracketType: 'GROUP',
                roundNumber: p.roundNumber,
                matchNumber: p.matchNumber,
                bracketSlot: `${grp.code}-R${p.roundNumber}-M${p.matchNumber}`,
                teamAId: p.teamAId,
                teamBId: p.teamBId,
                status: 'SCHEDULED',
              })),
            });
          }
        }
        createdGroups.push(grp);
      }

      await recordOutboxEventTx(tx, {
        eventType: 'group.allocation_completed',
        entityType: 'Tournament',
        entityId: tournament.id,
        correlationId: (req as any).requestId || null,
        payload: {
          tournamentId: tournament.id,
          tournamentName: tournament.name,
          stageId: targetStage,
          groupCount,
        },
      });

      return { stageId: targetStage, groups: createdGroups };
    });

    triggerOutboxDrain();
    cacheDelPrefix('pub:').catch(() => {});
    emitBracketUpdate(tournament.id, { action: 'GROUPS_GENERATED', stageId: result.stageId });
    return res.status(201).json(result);
  }
);

router.patch(
  '/tournaments/:id/groups/:groupId',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN),
  async (req, res) => {
    const { name, qualifyCount, teamIds } = req.body || {};
    const group = await prisma.tournamentGroup.findFirst({
      where: { id: req.params.groupId, tournamentId: req.params.id },
    });
    if (!group) return res.status(404).json({ error: 'Group not found' });

    const updated = await prisma.$transaction(async (tx) => {
      if (Array.isArray(teamIds)) {
        const uniqueIds = Array.from(new Set(teamIds.map(String)));
        await tx.stageTeam.deleteMany({
          where: { groupId: group.id },
        });
        if (uniqueIds.length > 0 && group.stageId) {
          await tx.stageTeam.deleteMany({
            where: { stageId: group.stageId, teamId: { in: uniqueIds } },
          });
          await tx.stageTeam.createMany({
            data: uniqueIds.map((teamId, idx) => ({
              stageId: group.stageId!,
              groupId: group.id,
              teamId,
              seed: idx + 1,
            })),
          });
        }
      }

      return tx.tournamentGroup.update({
        where: { id: group.id },
        data: {
          ...(name ? { name: String(name) } : {}),
          ...(qualifyCount !== undefined ? { qualifyCount: Number(qualifyCount) } : {}),
        },
        include: {
          teams: { include: { team: { select: { id: true, name: true, logoUrl: true } } } },
        },
      });
    });

    cacheDelPrefix('pub:').catch(() => {});
    emitBracketUpdate(req.params.id, { action: 'GROUP_UPDATED', groupId: group.id });
    return res.json({ group: updated });
  }
);

router.post(
  '/tournaments/:id/groups/:groupId/fixtures/generate',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN),
  async (req, res) => {
    const group = await prisma.tournamentGroup.findFirst({
      where: { id: req.params.groupId, tournamentId: req.params.id },
      include: { teams: { orderBy: { seed: 'asc' } } },
    });
    if (!group) return res.status(404).json({ error: 'Group not found' });
    if (group.teams.length < 2) {
      return res.status(400).json({ error: 'At least 2 teams in the group are required to generate fixtures.' });
    }

    const { doubleRoundRobin = false } = req.body || {};
    const pairings = generateRoundRobinPairings(
      group.teams.map((t) => t.teamId),
      Boolean(doubleRoundRobin)
    );

    const created = await prisma.$transaction(async (tx) => {
      await tx.match.deleteMany({
        where: { groupId: group.id },
      });
      return tx.match.createManyAndReturn({
        data: pairings.map((p) => ({
          tournamentId: req.params.id,
          stageId: group.stageId,
          groupId: group.id,
          bracketType: 'GROUP',
          roundNumber: p.roundNumber,
          matchNumber: p.matchNumber,
          bracketSlot: `${group.code}-R${p.roundNumber}-M${p.matchNumber}`,
          teamAId: p.teamAId,
          teamBId: p.teamBId,
          status: 'SCHEDULED',
        })),
      });
    });

    cacheDelPrefix('pub:').catch(() => {});
    emitBracketUpdate(req.params.id, { action: 'FIXTURES_GENERATED', groupId: group.id, matches: created.length });

    notifyTeamsParticipantsAndAdmins(
      group.teams.map((t) => t.teamId),
      {
        title: `Group Fixtures Live: ${group.code}`,
        message: `Round-robin fixtures for ${group.code} (${created.length} matches) have been generated.`,
        category: 'GROUP_FIXTURES',
        link: `/tournaments/${req.params.id}`,
      }
    ).catch((err) => console.error('Group fixtures notify failed:', err));

    return res.status(201).json({ matches: created });
  }
);

router.get('/tournaments/:id/groups/:groupId/standings', async (req, res) => {
  const tournament = await prisma.tournament.findUnique({ where: { id: req.params.id } });
  if (!tournament) return res.status(404).json({ error: 'Tournament not found' });
  const group = await prisma.tournamentGroup.findFirst({
    where: { id: req.params.groupId, tournamentId: req.params.id },
    include: {
      teams: { include: { team: { select: { id: true, name: true, logoUrl: true } } } },
      matches: true,
    },
  });
  if (!group) return res.status(404).json({ error: 'Group not found' });

  const { scoring, tieBreakers } = extractScoringAndTieBreakers(tournament);
  const standings = computeGroupStandings(
    group.teams.map((st) => ({ teamId: st.teamId, teamName: st.team.name, seed: st.seed })),
    group.matches,
    scoring,
    tieBreakers
  );
  return res.json({ group: { id: group.id, name: group.name, code: group.code }, standings });
});

router.get('/tournaments/:id/standings', async (req, res) => {
  const tournament = await prisma.tournament.findUnique({ where: { id: req.params.id } });
  if (!tournament) return res.status(404).json({ error: 'Tournament not found' });

  const groups = await prisma.tournamentGroup.findMany({
    where: { tournamentId: req.params.id },
    orderBy: { order: 'asc' },
    include: {
      teams: { include: { team: { select: { id: true, name: true, logoUrl: true } } } },
      matches: true,
    },
  });

  const { scoring, tieBreakers } = extractScoringAndTieBreakers(tournament);
  const groupStandings = groups.map((group) => ({
    groupId: group.id,
    code: group.code,
    name: group.name,
    qualifyCount: group.qualifyCount,
    standings: computeGroupStandings(
      group.teams.map((st) => ({ teamId: st.teamId, teamName: st.team.name, seed: st.seed })),
      group.matches,
      scoring,
      tieBreakers
    ),
  }));
  return res.json({ groups: groupStandings });
});

router.post(
  '/tournaments/:id/qualify',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN),
  async (req, res) => {
    const tournament = await prisma.tournament.findUnique({ where: { id: req.params.id } });
    if (!tournament) return res.status(404).json({ error: 'Tournament not found' });

    const { knockoutFormat = 'SINGLE_ELIMINATION', thirdPlaceMatch = false } = req.body || {};

    const unresolvedGroupMatches = await prisma.match.count({
      where: {
        tournamentId: tournament.id,
        groupId: { not: null },
        status: { notIn: ['COMPLETED', 'LOCKED'] },
      },
    });
    if (unresolvedGroupMatches > 0) {
      return res.status(409).json({
        error: `Cannot qualify teams while ${unresolvedGroupMatches} group match(es) are still unresolved or disputed.`,
      });
    }

    const groups = await prisma.tournamentGroup.findMany({
      where: { tournamentId: tournament.id },
      orderBy: { order: 'asc' },
      include: {
        teams: { include: { team: { select: { id: true, name: true } } } },
        matches: true,
      },
    });
    if (groups.length === 0) {
      return res.status(400).json({ error: 'No groups found for this tournament.' });
    }

    const { scoring, tieBreakers, cfg } = extractScoringAndTieBreakers(tournament);
    const qualifyPerGroup = Number(req.body?.qualifyPerGroup ?? cfg.qualifyPerGroup ?? groups[0].qualifyCount ?? 2);

    const standingsByGroup = groups.map((g) => ({
      groupCode: g.code,
      rows: computeGroupStandings(
        g.teams.map((st) => ({ teamId: st.teamId, teamName: st.team.name, seed: st.seed })),
        g.matches,
        scoring,
        tieBreakers
      ),
    }));
    const qualifiedTeamIds = orderQualifiersForKnockout(standingsByGroup, qualifyPerGroup);
    if (qualifiedTeamIds.length < 2) {
      return res.status(400).json({ error: 'At least 2 qualified teams are required for knockout.' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const existingKnockout = await tx.tournamentStage.findFirst({
        where: { tournamentId: tournament.id, stageType: 'KNOCKOUT' },
      });
      if (existingKnockout) {
        throw new Error('Knockout stage already generated for this tournament.');
      }

      const stageCount = await tx.tournamentStage.count({ where: { tournamentId: tournament.id } });
      const knockoutStage = await tx.tournamentStage.create({
        data: {
          tournamentId: tournament.id,
          name: 'Knockout Finals',
          order: stageCount + 1,
          stageType: 'KNOCKOUT',
          status: 'ACTIVE',
          qualifyCount: 1,
          config: { knockoutFormat, thirdPlaceMatch: Boolean(thirdPlaceMatch) },
        },
      });

      await tx.stageTeam.createMany({
        data: qualifiedTeamIds.map((teamId, idx) => ({
          stageId: knockoutStage.id,
          teamId,
          seed: idx + 1,
        })),
      });

      const matches = await generateKnockoutBracketTx(tx, {
        tournamentId: tournament.id,
        stageId: knockoutStage.id,
        teamIds: qualifiedTeamIds,
        format: knockoutFormat,
        thirdPlaceMatch: Boolean(thirdPlaceMatch),
      });

      await recordOutboxEventTx(tx, {
        eventType: 'qualification.completed',
        entityType: 'Tournament',
        entityId: tournament.id,
        correlationId: (req as any).requestId || null,
        payload: {
          tournamentId: tournament.id,
          tournamentName: tournament.name,
          stageId: knockoutStage.id,
          qualifiedCount: qualifiedTeamIds.length,
        },
      });

      return { stage: knockoutStage, qualifiedTeamIds, matches };
    });

    triggerOutboxDrain();
    cacheDelPrefix('pub:').catch(() => {});
    emitBracketUpdate(tournament.id, { action: 'KNOCKOUT_QUALIFIED', stageId: result.stage.id });

    notifyTeamsParticipantsAndAdmins(result.qualifiedTeamIds, {
      title: `Qualified for Knockout Finals: ${tournament.name}`,
      message: `Congratulations! Your team qualified from the group stage and is seeded in "${result.stage.name}" for ${tournament.name}.`,
      category: 'KNOCKOUT_QUALIFICATION',
      link: `/tournaments/${tournament.id}`,
    }).catch((err) => console.error('Knockout qualification notify failed:', err));

    return res.status(201).json(result);
  }
);

router.post(
  '/tournaments/:id/seed-bracket',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN),
  async (req, res) => {
    const tournament = await prisma.tournament.findUnique({ where: { id: req.params.id } });
    if (!tournament) return res.status(404).json({ error: 'Tournament not found' });

    const { format = tournament.format || 'SINGLE_ELIMINATION', thirdPlaceMatch = false, stageId } = req.body || {};
    const entries = await prisma.tournamentEntry.findMany({
      where: {
        tournamentId: tournament.id,
        status: { in: ['APPROVED', 'QUALIFIED_ACCEPTED'] },
      },
      orderBy: [{ seed: 'asc' }, { createdAt: 'asc' }],
    });
    if (entries.length < 2) {
      return res.status(400).json({ error: 'At least 2 approved teams are required to seed a bracket.' });
    }

    const matches = await prisma.$transaction(async (tx) => {
      await tx.match.deleteMany({
        where: {
          tournamentId: tournament.id,
          groupId: null,
          ...(stageId ? { stageId } : {}),
        },
      });
      const generated = await generateKnockoutBracketTx(tx, {
        tournamentId: tournament.id,
        stageId: stageId || null,
        teamIds: entries.map((e) => e.teamId),
        format,
        thirdPlaceMatch: Boolean(thirdPlaceMatch),
      });
      await recordOutboxEventTx(tx, {
        eventType: 'bracket.generated',
        entityType: 'Tournament',
        entityId: tournament.id,
        correlationId: (req as any).requestId || null,
        payload: {
          tournamentId: tournament.id,
          tournamentName: tournament.name,
          format,
          totalMatches: generated.totalMatches,
        },
      });
      return generated;
    });

    triggerOutboxDrain();
    cacheDelPrefix('pub:').catch(() => {});
    emitBracketUpdate(tournament.id, { action: 'BRACKET_SEEDED', matches: matches.totalMatches });

    notifyTeamsParticipantsAndAdmins(
      entries.map((e) => e.teamId),
      {
        title: `Bracket Seeded: ${tournament.name}`,
        message: `The ${format} bracket for ${tournament.name} has been seeded (${matches.totalMatches} matches).`,
        category: 'BRACKET_SEEDED',
        link: `/tournaments/${tournament.id}`,
      }
    ).catch((err) => console.error('Bracket seeded notify failed:', err));

    return res.status(201).json({ matches });
  }
);

router.get('/tournaments/:id/bracket', async (req, res) => {
  const matches = await prisma.match.findMany({
    where: { tournamentId: req.params.id, groupId: null },
    orderBy: [{ bracketType: 'asc' }, { roundNumber: 'asc' }, { matchNumber: 'asc' }],
    include: {
      teamA: { select: { id: true, name: true, logoUrl: true } },
      teamB: { select: { id: true, name: true, logoUrl: true } },
      participants: {
        orderBy: { placement: 'asc' },
        include: { team: { select: { id: true, name: true, logoUrl: true } } },
      },
    },
  });
  return res.json({ matches });
});

router.post(
  '/matches/:matchId/participants',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN),
  async (req, res) => {
    const match = await prisma.match.findUnique({ where: { id: req.params.matchId } });
    if (!match) return res.status(404).json({ error: 'Match not found' });

    const { participants } = req.body || {};
    if (!Array.isArray(participants) || participants.length === 0) {
      return res.status(400).json({ error: 'participants array is required' });
    }
    const participantIds = participants.map((p: any) => String(p.teamId));
    if (new Set(participantIds).size !== participantIds.length) {
      return res.status(400).json({ error: 'Duplicate teamId in match participants is not allowed.' });
    }

    const saved = await prisma.$transaction(async (tx) => {
      await tx.matchParticipant.deleteMany({ where: { matchId: match.id } });
      return tx.matchParticipant.createManyAndReturn({
        data: participants.map((p: any, idx: number) => ({
          matchId: match.id,
          teamId: String(p.teamId),
          lobbySlot: p.lobbySlot !== undefined ? Number(p.lobbySlot) : idx + 1,
          placement: p.placement !== undefined ? Number(p.placement) : null,
          kills: Number(p.kills ?? 0),
          points: Number(p.points ?? 0),
          stats: p.stats || undefined,
        })),
      });
    });

    cacheDelPrefix('pub:').catch(() => {});
    emitBracketUpdate(match.tournamentId, { action: 'LOBBY_PARTICIPANTS_UPDATED', matchId: match.id });
    return res.json({ participants: saved });
  }
);

export default router;

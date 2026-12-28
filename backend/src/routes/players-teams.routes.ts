import { Router } from 'express';
import { PERMISSIONS, playerVerificationSchema, teamCreateSchema } from '../shared';
import { prisma } from '../lib/prisma';
import {
  assertCollegeOwnership,
  authenticate,
  requireAdminTotp,
  requirePermission,
} from '../middleware/auth';
import { recordAuditLog } from '../lib/audit';
import { dispatchNotification, notifyTeamsParticipantsAndAdmins } from '../services/notifications.service';

const router = Router();

// List players (scoped to own college for College Admin, all for Super Admin)
router.get('/players', authenticate, requireAdminTotp, async (req, res) => {
  const isSuper = req.user!.role === 'SUPER_ADMIN';
  const targetCollegeId = isSuper
    ? req.query.collegeId
      ? String(req.query.collegeId)
      : undefined
    : req.user!.collegeId;

  if (!isSuper && !targetCollegeId) {
    return res.status(403).json({ error: 'No college associated with this account' });
  }

  const players = await prisma.player.findMany({
    where: {
      ...(targetCollegeId ? { collegeId: targetCollegeId } : {}),
      mergedIntoPlayerId: null,
    },
    include: {
      college: { select: { id: true, name: true, city: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ players });
});

// Add single player
router.post(
  '/players',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.PLAYER_MANAGE_OWN_COLLEGE),
  async (req, res) => {
    const collegeId = req.user!.role === 'SUPER_ADMIN' ? req.body.collegeId : req.user!.collegeId;
    if (!collegeId) return res.status(400).json({ error: 'collegeId required' });

    const { fullName, email, phone, studentRollNumber, gameIds, inGameRoles } = req.body;
    if (!fullName || !email) {
      return res.status(400).json({ error: 'fullName and email required' });
    }

    const player = await prisma.player.create({
      data: {
        collegeId,
        fullName,
        email,
        phone: phone || null,
        studentRollNumber: studentRollNumber || null,
        gameIds: gameIds || {},
        inGameRoles: inGameRoles || {},
      },
    });

    return res.status(201).json({ player });
  }
);

// Bulk CSV player upload (PDF §2.5)
router.post(
  '/players/bulk-csv',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.PLAYER_MANAGE_OWN_COLLEGE),
  async (req, res) => {
    const collegeId = req.user!.role === 'SUPER_ADMIN' ? req.body.collegeId : req.user!.collegeId;
    if (!collegeId) return res.status(400).json({ error: 'collegeId required' });

    const csvText = String(req.body?.csvText || '').trim();
    if (!csvText) return res.status(400).json({ error: 'csvText is required' });

    const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) return res.status(400).json({ error: 'Empty CSV' });

    const startIdx = lines[0].toLowerCase().includes('email') ? 1 : 0;
    const created: any[] = [];

    for (let i = startIdx; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      if (cols.length < 2) continue;
      const [fullName, email, phone, studentRollNumber, valorantId, bgmiId] = cols;
      if (!fullName || !email) continue;
      const p = await prisma.player.create({
        data: {
          collegeId,
          fullName,
          email,
          phone: phone || null,
          studentRollNumber: studentRollNumber || null,
          gameIds: {
            ...(valorantId ? { valorant: valorantId } : {}),
            ...(bgmiId ? { bgmi: bgmiId } : {}),
          },
        },
      });
      created.push(p);
    }

    return res.status(201).json({ importedCount: created.length, players: created });
  }
);

// Verify, reject, or suspend player with reason (PDF §2.5 & §3.2)
router.post('/players/:id/verify', authenticate, requireAdminTotp, async (req, res) => {
  const parsed = playerVerificationSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const player = await prisma.player.findUnique({ where: { id: req.params.id } });
  if (!player) return res.status(404).json({ error: 'Player not found' });

  if (!assertCollegeOwnership(req, player.collegeId)) {
    return res.status(403).json({ error: 'College admin cannot touch another college’s players.' });
  }

  const isSuspended = parsed.data.status === 'SUSPENDED';
  const updated = await prisma.player.update({
    where: { id: player.id },
    data: {
      verificationStatus: parsed.data.status,
      verificationReason: parsed.data.reason,
      isSuspended,
      suspendedReason: isSuspended ? parsed.data.reason : null,
    },
  });

  await recordAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: `PLAYER_${parsed.data.status}`,
    entityType: 'Player',
    entityId: player.id,
    beforeValue: { status: player.verificationStatus },
    afterValue: { status: parsed.data.status },
    reason: parsed.data.reason,
    ipAddress: req.ip,
  });

  await dispatchNotification({
    userId: player.userId ?? undefined,
    email: player.email,
    title: `Player Verification: ${parsed.data.status}`,
    message: `Your player profile status is now ${parsed.data.status}.${parsed.data.reason ? ` Reason: ${parsed.data.reason}` : ''}`,
    category: 'PLAYER_VERIFICATION',
    link: '/profile',
  });

  return res.json({ player: updated });
});

// Super Admin: Merge duplicate players (PDF §3.2)
router.post(
  '/players/merge',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.PLAYER_MERGE_DUPLICATES),
  async (req, res) => {
    const { sourcePlayerId, targetPlayerId, reason } = req.body;
    if (!sourcePlayerId || !targetPlayerId || !reason) {
      return res.status(400).json({ error: 'sourcePlayerId, targetPlayerId, and reason required' });
    }
    await prisma.$transaction([
      prisma.teamMember.updateMany({
        where: { playerId: sourcePlayerId },
        data: { playerId: targetPlayerId },
      }),
      prisma.player.update({
        where: { id: sourcePlayerId },
        data: { mergedIntoPlayerId: targetPlayerId, isSuspended: true, suspendedReason: reason },
      }),
    ]);

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: 'PLAYERS_MERGED',
      entityType: 'Player',
      entityId: targetPlayerId,
      beforeValue: { sourcePlayerId },
      afterValue: { targetPlayerId },
      reason,
      ipAddress: req.ip,
    });

    return res.json({ merged: true });
  }
);

// Teams list
router.get('/teams', authenticate, requireAdminTotp, async (req, res) => {
  const isSuper = req.user!.role === 'SUPER_ADMIN';
  const targetCollegeId = isSuper
    ? req.query.collegeId
      ? String(req.query.collegeId)
      : undefined
    : req.user!.collegeId;

  const teams = await prisma.team.findMany({
    where: {
      ...(targetCollegeId ? { collegeId: targetCollegeId } : {}),
      isDisbanded: false,
    },
    include: {
      college: { select: { id: true, name: true } },
      game: { select: { id: true, name: true, shortCode: true, teamSize: true, substitutesCount: true } },
      leaderPlayer: { select: { id: true, fullName: true } },
      members: { include: { player: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ teams });
});

// Create team with starters, substitutes, and team leader (PDF §2.5)
router.post(
  '/teams',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.TEAM_MANAGE_OWN_COLLEGE),
  async (req, res) => {
    const parsed = teamCreateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const collegeId = req.user!.role === 'SUPER_ADMIN' ? req.body.collegeId : req.user!.collegeId;
    if (!collegeId) return res.status(400).json({ error: 'collegeId required' });

    const team = await prisma.team.create({
      data: {
        collegeId,
        gameId: parsed.data.gameId,
        name: parsed.data.name,
        logoUrl: parsed.data.logoUrl || null,
        leaderPlayerId: parsed.data.leaderPlayerId || null,
        members: {
          create: parsed.data.members.map((m) => ({
            playerId: m.playerId,
            slotType: m.slotType,
            inGameRole: m.inGameRole || null,
          })),
        },
      },
      include: { members: { include: { player: true } }, game: true },
    });

    return res.status(201).json({ team });
  }
);

router.patch('/teams/:id/logo', authenticate, requireAdminTotp, async (req, res) => {
  const team = await prisma.team.findUnique({ where: { id: req.params.id } });
  if (!team) return res.status(404).json({ error: 'Team not found' });
  if (!assertCollegeOwnership(req, team.collegeId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const logoUrl = req.body?.logoUrl ? String(req.body.logoUrl).trim() : null;
  const updated = await prisma.team.update({
    where: { id: team.id },
    data: { logoUrl },
  });
  return res.json({ team: updated });
});

router.post('/teams/:id/lock', authenticate, requireAdminTotp, async (req, res) => {
  const team = await prisma.team.findUnique({ where: { id: req.params.id } });
  if (!team) return res.status(404).json({ error: 'Team not found' });
  if (!assertCollegeOwnership(req, team.collegeId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const updated = await prisma.team.update({
    where: { id: team.id },
    data: { rosterLocked: Boolean(req.body.locked ?? true) },
  });

  await notifyTeamsParticipantsAndAdmins([team.id], {
    title: `Team Roster ${updated.rosterLocked ? 'Locked' : 'Unlocked'}: ${team.name}`,
    message: `Your team "${team.name}" roster has been ${updated.rosterLocked ? 'locked' : 'unlocked'} by an administrator.`,
    category: 'TEAM_ROSTER',
    link: '/dashboard',
    includeCollegeAdmins: false,
  });

  return res.json({ team: updated });
});

router.post('/teams/:id/disband', authenticate, requireAdminTotp, async (req, res) => {
  const team = await prisma.team.findUnique({ where: { id: req.params.id } });
  if (!team) return res.status(404).json({ error: 'Team not found' });
  if (!assertCollegeOwnership(req, team.collegeId)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const updated = await prisma.team.update({
    where: { id: team.id },
    data: { isDisbanded: true },
  });

  await notifyTeamsParticipantsAndAdmins([team.id], {
    title: `Team Disbanded: ${team.name}`,
    message: `Team "${team.name}" has been disbanded by an administrator.`,
    category: 'TEAM_ROSTER',
    link: '/dashboard',
    includeCollegeAdmins: false,
  });

  return res.json({ team: updated });
});

export default router;

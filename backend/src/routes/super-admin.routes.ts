import { Router } from 'express';
import bcrypt from 'bcryptjs';
import {
  DEFAULT_OPEN_DECISIONS,
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSIONS,
  type RoleKey,
} from '../shared';
import { prisma } from '../lib/prisma';
import { cacheDelPrefix } from '../lib/cache';
import { authenticate, requireAdminTotp, requirePermission } from '../middleware/auth';
import { recordAuditLog } from '../lib/audit';
import { dispatchNotification, notifyAllSuperAdmins, notifyAnnouncementAudience, notifyUserById } from '../services/notifications.service';

const router = Router();

router.use(authenticate, requireAdminTotp);

router.get('/dashboard', requirePermission(PERMISSIONS.AUDIT_LOG_VIEW), async (_req, res) => {
  const [
    pendingColleges,
    pendingEntries,
    openDisputes,
    pendingSponsors,
    pendingCorrections,
    totalColleges,
    unconfirmedColleges,
  ] = await Promise.all([
    prisma.college.count({ where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'NEEDS_INFORMATION'] } } }),
    prisma.tournamentEntry.count({ where: { status: 'PENDING' } }),
    prisma.dispute.count({ where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } } }),
    prisma.sponsorApplication.count({ where: { status: 'PENDING' } }),
    prisma.scoreCorrectionRequest.count({ where: { status: 'PENDING_SECOND_ADMIN' } }),
    prisma.college.count({ where: { status: 'APPROVED' } }),
    prisma.college.count({ where: { status: 'APPROVED', seasonConfirmations: { none: {} } } }),
  ]);

  return res.json({
    counts: {
      pendingColleges,
      pendingEntries,
      openDisputes,
      pendingSponsors,
      pendingCorrections,
      totalColleges,
      unconfirmedColleges,
    },
  });
});

// Sponsors management (PDF §3.2 & §3.3 conflict of interest check)
router.get('/sponsors', requirePermission(PERMISSIONS.SPONSOR_APPROVE_MANAGE), async (_req, res) => {
  const sponsors = await prisma.sponsorApplication.findMany({
    include: { tournament: { select: { id: true, name: true, level: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ sponsors });
});

router.post(
  '/sponsors/:id/review',
  requirePermission(PERMISSIONS.SPONSOR_APPROVE_MANAGE),
  async (req, res) => {
    const sponsor = await prisma.sponsorApplication.findUnique({ where: { id: req.params.id } });
    if (!sponsor) return res.status(404).json({ error: 'Sponsor application not found' });

    if (sponsor.conflictUserIds.includes(req.user!.id)) {
      return res.status(403).json({
        error: 'Conflict-of-interest safeguard: hand this sponsor review to another Super Admin.',
      });
    }

    const updated = await prisma.sponsorApplication.update({
      where: { id: sponsor.id },
      data: {
        status: req.body.status,
        reviewReason: req.body.reason || null,
        reviewerQuestion:
          req.body.reviewerQuestion !== undefined ? req.body.reviewerQuestion : sponsor.reviewerQuestion,
        deliveryStatus: req.body.deliveryStatus || sponsor.deliveryStatus,
        tier: req.body.tier || sponsor.tier,
        agreementNotes: req.body.agreementNotes || sponsor.agreementNotes,
        placementConfig: req.body.placementConfig || sponsor.placementConfig,
        reviewedByUserId: req.user!.id,
      },
    });

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: `SPONSOR_${req.body.status}`,
      entityType: 'SponsorApplication',
      entityId: sponsor.id,
      beforeValue: { status: sponsor.status },
      afterValue: { status: req.body.status },
      reason: req.body.reason || req.body.reviewerQuestion,
      ipAddress: req.ip,
    });

    const frontendBase = (process.env.FRONTEND_URL || '').split(',')[0].trim().replace(/\/$/, '');
    const trackerUrl = `${frontendBase}/sponsors/track/${updated.trackingToken}`;
    await dispatchNotification({
      email: updated.contactEmail,
      title: `Sponsor Application Update: ${updated.status} — ${updated.companyName}`,
      message: [
        `Your sponsor application for ${updated.companyName} (${updated.tier}) is now: ${updated.status}.`,
        req.body.reason ? `Notes: ${req.body.reason}` : '',
        req.body.reviewerQuestion ? `Question from reviewer: ${req.body.reviewerQuestion}` : '',
        '',
        `View & respond on your private tracker: ${trackerUrl}`,
      ]
        .filter(Boolean)
        .join('\n'),
      category: 'SPONSOR_REVIEW',
    });

    cacheDelPrefix('pub:').catch(() => {});
    return res.json({ sponsor: updated });
  }
);

// Content, Announcements, Email & SMS Templates (PDF §3.2)
router.get('/content', requirePermission(PERMISSIONS.CONTENT_AND_COMMS_MANAGE), async (_req, res) => {
  const [items, templates, announcements] = await Promise.all([
    prisma.contentItem.findMany({ orderBy: { updatedAt: 'desc' } }),
    prisma.notificationTemplate.findMany({ orderBy: { key: 'asc' } }),
    prisma.announcement.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
  ]);
  return res.json({ items, templates, announcements });
});

router.post('/content', requirePermission(PERMISSIONS.CONTENT_AND_COMMS_MANAGE), async (req, res) => {
  const { kind, slug, title, body, isPublished = true } = req.body;
  const item = await prisma.contentItem.upsert({
    where: { slug },
    update: { kind, title, body, isPublished },
    create: { kind, slug, title, body, isPublished },
  });
  return res.json({ item });
});

router.post('/announcements', requirePermission(PERMISSIONS.CONTENT_AND_COMMS_MANAGE), async (req, res) => {
  const audience = req.body.audience || 'ALL';
  const announcement = await prisma.announcement.create({
    data: {
      createdByUserId: req.user!.id,
      title: req.body.title,
      message: req.body.message,
      audience,
    },
  });

  notifyAnnouncementAudience({
    audience,
    title: req.body.title,
    message: req.body.message,
    link: '/dashboard',
  }).catch((err) => console.error('Super admin announcement notify failed:', err));

  return res.status(201).json({ announcement });
});

// Audit Logs (PDF §3.3)
router.get('/audit-logs', requirePermission(PERMISSIONS.AUDIT_LOG_VIEW), async (req, res) => {
  const entityType = req.query.entityType ? String(req.query.entityType) : undefined;
  const logs = await prisma.auditLog.findMany({
    where: entityType ? { entityType } : {},
    include: { actor: { select: { id: true, name: true, email: true, role: true } } },
    orderBy: { createdAt: 'desc' },
    take: 150,
  });
  return res.json({ logs });
});

// Open Decisions Platform Settings (PDF §9)
router.get('/settings/open-decisions', requirePermission(PERMISSIONS.SETTINGS_MANAGE), async (_req, res) => {
  const row = await prisma.platformSetting.findUnique({ where: { key: 'open_decisions' } });
  return res.json({ openDecisions: row?.value ?? DEFAULT_OPEN_DECISIONS });
});

router.put('/settings/open-decisions', requirePermission(PERMISSIONS.SETTINGS_MANAGE), async (req, res) => {
  const existing = await prisma.platformSetting.findUnique({ where: { key: 'open_decisions' } });
  const merged = { ...(DEFAULT_OPEN_DECISIONS as any), ...(existing?.value as any), ...req.body };
  if (merged.minSuperAdminAccounts < 2) {
    merged.minSuperAdminAccounts = 2; // PDF §3.3 safeguard
  }

  const saved = await prisma.platformSetting.upsert({
    where: { key: 'open_decisions' },
    update: { value: merged },
    create: { key: 'open_decisions', value: merged },
  });

  await recordAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: 'OPEN_DECISIONS_UPDATED',
    entityType: 'PlatformSetting',
    entityId: 'open_decisions',
    beforeValue: existing?.value ?? DEFAULT_OPEN_DECISIONS,
    afterValue: merged,
    reason: req.body.reason || 'Updated platform configuration toggles.',
    ipAddress: req.ip,
  });

  return res.json({ openDecisions: saved.value });
});

// About Page Images management (Cloudflare R2 overrides stored in PlatformSetting)
router.get('/settings/about-images', requirePermission(PERMISSIONS.CONTENT_AND_COMMS_MANAGE), async (_req, res) => {
  const row = await prisma.platformSetting.findUnique({ where: { key: 'about_images' } });
  return res.json({ aboutImages: row?.value ?? {} });
});

router.put('/settings/about-images', requirePermission(PERMISSIONS.CONTENT_AND_COMMS_MANAGE), async (req, res) => {
  const existing = await prisma.platformSetting.findUnique({ where: { key: 'about_images' } });
  const incoming = req.body && typeof req.body === 'object' ? req.body : {};
  const allowedKeys = new Set([
    'heroBanner',
    'collegesBanner',
    'beat1Stage',
    'beat2Ops',
    'beat3Arena',
    'beat4Perks',
    'teamPrakhar',
    'teamSanjay',
    'teamKrishna',
    'teamAsh',
    'teamBhuvan',
    'teamAryan',
  ]);
  const next: Record<string, string | null> = { ...((existing?.value as Record<string, string | null>) || {}) };
  for (const [k, v] of Object.entries(incoming)) {
    if (!allowedKeys.has(k)) continue;
    if (v === null || v === '') {
      delete next[k];
    } else if (typeof v === 'string') {
      next[k] = v.trim();
    }
  }

  const saved = await prisma.platformSetting.upsert({
    where: { key: 'about_images' },
    update: { value: next },
    create: { key: 'about_images', value: next },
  });

  await recordAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: 'ABOUT_IMAGES_UPDATED',
    entityType: 'PlatformSetting',
    entityId: 'about_images',
    beforeValue: existing?.value ?? {},
    afterValue: next,
    reason: 'Updated About page media assets.',
    ipAddress: req.ip,
  });

  cacheDelPrefix('pub:').catch(() => {});
  return res.json({ aboutImages: saved.value });
});

// Staff & Extensible Roles (PDF §3.2, §3.3, §8)
router.get('/staff', requirePermission(PERMISSIONS.STAFF_MANAGE_ADMINS), async (_req, res) => {
  const staff = await prisma.user.findMany({
    where: { role: { notIn: ['PLAYER', 'VISITOR', 'COLLEGE_ADMIN'] } },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      customPermissions: true,
      isActive: true,
      isSuspended: true,
      totpEnabled: true,
      lastLoginAt: true,
      lastAccessReviewAt: true,
    },
    orderBy: { createdAt: 'asc' },
  });
  return res.json({ staff, roleTemplates: DEFAULT_ROLE_PERMISSIONS });
});

router.post('/staff', requirePermission(PERMISSIONS.STAFF_MANAGE_ADMINS), async (req, res) => {
  const { name, email, phone, password, role = 'SUPER_ADMIN', customPermissions = [], reason } = req.body;
  if (!name || !email || !password || !reason) {
    return res.status(400).json({ error: 'name, email, password, and reason required' });
  }
  if (role !== 'SUPER_ADMIN') {
    return res.status(400).json({
      error: 'Only SUPER_ADMIN staff accounts are active in the current Two-Role Model.',
    });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      name,
      email: email.toLowerCase(),
      phone: phone || null,
      passwordHash,
      role: role as RoleKey as any,
      customPermissions,
      lastAccessReviewAt: new Date(),
    },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      customPermissions: true,
      isActive: true,
      createdAt: true,
    },
  });

  await recordAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: 'STAFF_ACCOUNT_CREATED',
    entityType: 'User',
    entityId: user.id,
    afterValue: { email: user.email, role: user.role },
    reason,
    ipAddress: req.ip,
  });

  await notifyAllSuperAdmins(
    'New Staff Account Created',
    `${user.name} was appointed as ${user.role}.`,
    'STAFF',
    '/super-admin/settings'
  );

  return res.status(201).json({ user });
});

// Enforce PDF §3.3 safeguard: keep at least two active super admin accounts
router.patch('/staff/:id/suspend', requirePermission(PERMISSIONS.STAFF_MANAGE_ADMINS), async (req, res) => {
  const target = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!target) return res.status(404).json({ error: 'Staff user not found' });

  const suspend = Boolean(req.body.suspend ?? true);
  const reason = String(req.body.reason || '').trim();
  if (reason.length < 5) return res.status(400).json({ error: 'Written reason required for suspension/role changes.' });

  if (suspend && target.role === 'SUPER_ADMIN') {
    const activeSuperAdmins = await prisma.user.count({
      where: { role: 'SUPER_ADMIN', isActive: true, isSuspended: false },
    });
    if (activeSuperAdmins <= 2) {
      return res.status(409).json({
        error: 'Safeguard: Platform must retain at least two active Super Admin accounts.',
      });
    }
  }

  const updated = await prisma.user.update({
    where: { id: target.id },
    data: { isSuspended: suspend, suspendedReason: suspend ? reason : null },
  });

  await recordAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: suspend ? 'STAFF_SUSPENDED' : 'STAFF_REINSTATED',
    entityType: 'User',
    entityId: target.id,
    reason,
    ipAddress: req.ip,
  });

  await notifyUserById(target.id, {
    title: suspend ? 'Account Suspended' : 'Account Reinstated',
    message: suspend
      ? `Your staff account has been suspended. Reason: ${reason}`
      : `Your staff account has been reinstated. Reason: ${reason}`,
    category: 'ACCOUNT_STATUS',
    link: '/dashboard',
  });

  return res.json({ user: updated });
});

// Locked Score Correction Requests queue for Super Admins
router.get('/correction-requests', requirePermission(PERMISSIONS.SCORE_EDIT_LOCKED_PROPOSE), async (_req, res) => {
  const requests = await prisma.scoreCorrectionRequest.findMany({
    include: {
      match: {
        include: {
          tournament: { select: { id: true, name: true } },
          teamA: { select: { name: true } },
          teamB: { select: { name: true } },
        },
      },
      proposedBy: { select: { id: true, name: true, email: true } },
      approvedBy: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ requests });
});

// All Users directory & full role/suspension control
router.get('/users', requirePermission(PERMISSIONS.STAFF_MANAGE_ADMINS), async (req, res) => {
  const q = String(req.query.q || '').trim();
  const users = await prisma.user.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
            { displayName: { contains: q, mode: 'insensitive' } },
          ],
        }
      : undefined,
    select: {
      id: true,
      name: true,
      displayName: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      isSuspended: true,
      suspendedReason: true,
      totpEnabled: true,
      city: true,
      state: true,
      createdAt: true,
      collegeAdminOf: { select: { id: true, name: true, status: true } },
      playerProfile: { select: { id: true, verificationStatus: true, college: { select: { name: true } } } },
      _count: { select: { playerDocuments: true, playerGames: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  return res.json({ users });
});

router.patch('/users/:id/role', requirePermission(PERMISSIONS.STAFF_MANAGE_ADMINS), async (req, res) => {
  const target = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!target) return res.status(404).json({ error: 'User not found' });

  const nextRole = String(req.body.role || '');
  const reason = String(req.body.reason || '').trim();
  if (!['PLAYER', 'COLLEGE_ADMIN', 'SUPER_ADMIN'].includes(nextRole)) {
    return res.status(400).json({ error: 'Invalid role' });
  }
  if (reason.length < 3) {
    return res.status(400).json({ error: 'Written reason required for role change' });
  }

  if (target.role === 'SUPER_ADMIN' && nextRole !== 'SUPER_ADMIN') {
    const activeSuperAdmins = await prisma.user.count({
      where: { role: 'SUPER_ADMIN', isActive: true, isSuspended: false },
    });
    if (activeSuperAdmins <= 2) {
      return res.status(409).json({
        error: 'Safeguard: Platform must retain at least two active Super Admin accounts.',
      });
    }
  }

  const updated = await prisma.user.update({
    where: { id: target.id },
    data: { role: nextRole as any },
    select: { id: true, name: true, email: true, role: true, isSuspended: true },
  });

  await recordAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: 'USER_ROLE_CHANGED',
    entityType: 'User',
    entityId: target.id,
    beforeValue: { role: target.role },
    afterValue: { role: nextRole },
    reason,
    ipAddress: req.ip,
  });

  await notifyUserById(target.id, {
    title: 'Account Role Updated',
    message: `Your account role has been updated from ${target.role} to ${nextRole}. Reason: ${reason}`,
    category: 'ACCOUNT_ROLE',
    link: '/dashboard',
  });

  return res.json({ user: updated });
});

router.patch('/users/:id/suspend', requirePermission(PERMISSIONS.STAFF_MANAGE_ADMINS), async (req, res) => {
  const target = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!target) return res.status(404).json({ error: 'User not found' });

  const suspend = Boolean(req.body.suspend ?? true);
  const reason = String(req.body.reason || '').trim();
  if (reason.length < 3) {
    return res.status(400).json({ error: 'Written reason required for suspension changes.' });
  }

  if (suspend && target.role === 'SUPER_ADMIN') {
    const activeSuperAdmins = await prisma.user.count({
      where: { role: 'SUPER_ADMIN', isActive: true, isSuspended: false },
    });
    if (activeSuperAdmins <= 2) {
      return res.status(409).json({
        error: 'Safeguard: Platform must retain at least two active Super Admin accounts.',
      });
    }
  }

  const updated = await prisma.user.update({
    where: { id: target.id },
    data: { isSuspended: suspend, suspendedReason: suspend ? reason : null },
    select: { id: true, name: true, email: true, role: true, isSuspended: true },
  });

  await recordAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: suspend ? 'USER_SUSPENDED' : 'USER_REINSTATED',
    entityType: 'User',
    entityId: target.id,
    reason,
    ipAddress: req.ip,
  });

  await notifyUserById(target.id, {
    title: suspend ? 'Account Suspended' : 'Account Reinstated',
    message: suspend
      ? `Your account has been suspended. Reason: ${reason}`
      : `Your account has been reinstated. Reason: ${reason}`,
    category: 'ACCOUNT_STATUS',
    link: '/dashboard',
  });

  return res.json({ user: updated });
});

// Player Encrypted Proof Documents Queue
router.get('/player-documents', requirePermission(PERMISSIONS.AUDIT_LOG_VIEW), async (_req, res) => {
  const documents = await prisma.playerDocument.findMany({
    include: {
      user: {
        select: {
          id: true,
          name: true,
          displayName: true,
          email: true,
          playerProfile: { select: { id: true, verificationStatus: true, college: { select: { name: true } } } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 150,
  });
  return res.json({ documents });
});

router.post('/player-documents/:docId/review', requirePermission(PERMISSIONS.AUDIT_LOG_VIEW), async (req, res) => {
  const { status, reason = '' } = req.body;
  if (!['VERIFIED', 'REJECTED', 'EXPIRED'].includes(status)) {
    return res.status(400).json({ error: 'Invalid proof review status' });
  }
  const doc = await prisma.playerDocument.findUnique({ where: { id: req.params.docId } });
  if (!doc) return res.status(404).json({ error: 'Document not found' });

  const updated = await prisma.playerDocument.update({
    where: { id: doc.id },
    data: { status, rejectionReason: status === 'REJECTED' ? String(reason || 'Document unclear') : null },
  });

  if (status === 'VERIFIED') {
    const userDocs = await prisma.playerDocument.findMany({
      where: { userId: doc.userId, status: 'VERIFIED' },
    });
    const cats = new Set(userDocs.map((d) => d.category));
    if (cats.has('GOVT_ID') && cats.has('COLLEGE_ID')) {
      await prisma.player.updateMany({
        where: { userId: doc.userId },
        data: { verificationStatus: 'VERIFIED', verificationReason: 'Identity & student proofs verified by Super Admin.' },
      });
    }
  } else if (status === 'REJECTED') {
    await prisma.player.updateMany({
      where: { userId: doc.userId },
      data: { verificationStatus: 'REJECTED', verificationReason: String(reason || 'Document rejected') },
    });
  }

  await dispatchNotification({
    userId: doc.userId,
    title: `Identity Proof ${status === 'VERIFIED' ? 'Verified' : 'Update'}`,
    message:
      status === 'VERIFIED'
        ? `Your ${doc.category} document has been verified.`
        : `Your ${doc.category} document status is now ${status}. ${reason ? `Reason: ${reason}` : ''}`,
    category: 'PLAYER_PROOF_REVIEW',
    link: '/profile?tab=proofs',
  });

  await recordAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: `PLAYER_DOCUMENT_${status}`,
    entityType: 'PlayerDocument',
    entityId: doc.id,
    beforeValue: { status: doc.status },
    afterValue: { status },
    reason: String(reason || ''),
    ipAddress: req.ip,
  });

  return res.json({ document: updated });
});

// Full Tournaments + Entries + Matches Console for Super Admin
router.get('/tournaments', requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN), async (_req, res) => {
  const tournaments = await prisma.tournament.findMany({
    include: {
      game: { select: { id: true, name: true, shortCode: true, logoUrl: true } },
      season: { select: { id: true, name: true } },
      entries: {
        include: {
          team: { select: { id: true, name: true } },
          college: { select: { id: true, name: true, city: true } },
        },
        orderBy: [{ seed: 'asc' }, { createdAt: 'asc' }],
      },
      matches: {
        include: {
          teamA: { select: { id: true, name: true } },
          teamB: { select: { id: true, name: true } },
        },
        orderBy: [{ roundNumber: 'asc' }, { matchNumber: 'asc' }],
      },
    },
    orderBy: { startDate: 'desc' },
  });
  return res.json({ tournaments });
});

router.get('/tournaments/:id', requirePermission(PERMISSIONS.BRACKET_SEED_AND_RUN), async (req, res) => {
  const tournament = await prisma.tournament.findUnique({
    where: { id: req.params.id },
    include: {
      game: { select: { id: true, name: true, shortCode: true, logoUrl: true } },
      season: { select: { id: true, name: true } },
      entries: {
        include: {
          team: { select: { id: true, name: true, logoUrl: true } },
          college: { select: { id: true, name: true, city: true } },
        },
        orderBy: [{ seed: 'asc' }, { createdAt: 'asc' }],
      },
      stages: {
        orderBy: { order: 'asc' },
      },
      groups: {
        orderBy: { order: 'asc' },
        include: {
          teams: {
            orderBy: [{ rank: 'asc' }, { points: 'desc' }],
            include: { team: { select: { id: true, name: true } } },
          },
        },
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
  if (!tournament) return res.status(404).json({ error: 'Tournament not found' });
  return res.json({ tournament });
});

export default router;

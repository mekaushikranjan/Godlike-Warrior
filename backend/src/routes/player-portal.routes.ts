import { Router } from 'express';
import multer from 'multer';
import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { readEncryptedFile, saveEncryptedFile } from '../services/storage.service';
import { recordAuditLog } from '../lib/audit';
import { dispatchNotification, notifyCollegeAdmins } from '../services/notifications.service';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const ALLOWED_PROOF_MIMES = new Set(['image/jpeg', 'image/png', 'application/pdf']);
const ALLOWED_CATEGORIES = new Set(['GOVT_ID', 'COLLEGE_ID', 'SELFIE_WITH_ID', 'GUARDIAN_CONSENT']);

function isUnder18(dob: Date | null): boolean {
  if (!dob) return false;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
  return age < 18;
}

function computeProfileCompletion(user: any, docs: any[], games: any[]) {
  const checks = [
    { key: 'name', label: 'Full name (as on ID)', ok: Boolean(user.name) },
    { key: 'displayName', label: 'Display name / gamer tag', ok: Boolean(user.displayName) },
    { key: 'phone', label: 'Phone number', ok: Boolean(user.phone) },
    { key: 'dateOfBirth', label: 'Date of birth', ok: Boolean(user.dateOfBirth) },
    { key: 'cityState', label: 'City & State', ok: Boolean(user.city && user.state) },
    { key: 'college', label: 'College selection', ok: Boolean(user.playerProfile?.collegeId) },
    {
      key: 'courseYear',
      label: 'Course, year & enrollment number',
      ok: Boolean(user.course && user.yearOfStudy && user.enrollmentNumber),
    },
    {
      key: 'proofs',
      label: 'Identity proofs (Govt ID + College ID)',
      ok:
        docs.some((d) => d.category === 'GOVT_ID' && d.status !== 'REJECTED') &&
        docs.some((d) => d.category === 'COLLEGE_ID' && d.status !== 'REJECTED'),
    },
    { key: 'games', label: 'At least one game ID & role', ok: games.length > 0 },
    { key: 'fairPlay', label: 'Terms & Fair Play acceptance', ok: Boolean(user.acceptedFairPlay) },
  ];

  if (isUnder18(user.dateOfBirth)) {
    checks.push({
      key: 'guardian',
      label: 'Parent/guardian consent (under 18)',
      ok: Boolean(
        user.guardianName &&
          user.guardianPhone &&
          user.guardianConsentGiven &&
          docs.some((d) => d.category === 'GUARDIAN_CONSENT' && d.status !== 'REJECTED')
      ),
    });
  }

  const completed = checks.filter((c) => c.ok).length;
  const pct = Math.round((completed / checks.length) * 100);
  return {
    percentage: pct,
    missing: checks.filter((c) => !c.ok).map((c) => c.label),
  };
}

// Public list of approved colleges for player onboarding & search
router.get('/approved-colleges', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const colleges = await prisma.college.findMany({
    where: {
      status: 'APPROVED',
      mergedIntoCollegeId: null,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { city: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      name: true,
      city: true,
      state: true,
      type: true,
    },
    orderBy: { name: 'asc' },
    take: 50,
  });
  return res.json({ colleges });
});

router.use(authenticate);

// Complete Player Dashboard & Profile state (Player Guide §11)
router.get('/me', async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: {
      collegeAdminOf: {
        include: {
          registrations: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      },
      playerProfile: {
        include: {
          college: { select: { id: true, name: true, city: true, state: true } },
          teamMemberships: {
            where: { status: { notIn: ['LEFT', 'REMOVED'] } },
            include: {
              team: {
                include: {
                  game: true,
                  leaderPlayer: { select: { id: true, fullName: true, displayName: true } },
                  members: {
                    where: { status: { notIn: ['LEFT', 'REMOVED'] } },
                    include: {
                      player: { select: { id: true, fullName: true, displayName: true } },
                    },
                  },
                  entries: {
                    include: {
                      tournament: {
                        include: {
                          game: true,
                          matches: {
                            include: {
                              teamA: { select: { id: true, name: true } },
                              teamB: { select: { id: true, name: true } },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      playerDocuments: {
        select: {
          id: true,
          category: true,
          originalFilename: true,
          mimeType: true,
          sizeBytes: true,
          status: true,
          rejectionReason: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      },
      playerGames: {
        include: { game: true },
        orderBy: { createdAt: 'desc' },
      },
      notifications: {
        orderBy: { createdAt: 'desc' },
        take: 15,
      },
    },
  });

  if (!user) return res.status(404).json({ error: 'User not found' });

  const completion = computeProfileCompletion(user, user.playerDocuments, user.playerGames);
  const under18 = isUnder18(user.dateOfBirth);

  return res.json({
    profile: {
      id: user.id,
      email: user.email,
      phone: user.phone,
      name: user.name,
      displayName: user.displayName,
      role: user.role,
      dateOfBirth: user.dateOfBirth,
      ageBand: user.dateOfBirth ? (under18 ? 'UNDER_18' : 'ADULT') : null,
      isUnder18: under18,
      gender: user.gender,
      city: user.city,
      state: user.state,
      course: user.course,
      yearOfStudy: user.yearOfStudy,
      enrollmentNumber: user.enrollmentNumber,
      socialLinks: user.socialLinks,
      guardianName: user.guardianName,
      guardianPhone: user.guardianPhone,
      guardianConsentGiven: user.guardianConsentGiven,
      acceptedFairPlay: user.acceptedFairPlay,
      collegeAdminOf: user.collegeAdminOf,
      playerRecord: user.playerProfile,
      documents: user.playerDocuments,
      games: user.playerGames,
      notifications: user.notifications,
      completion,
    },
  });
});

// Update Player Personal & College Details (Player Guide §4)
router.patch('/profile', async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: { playerProfile: true },
  });
  if (!user) return res.status(404).json({ error: 'User not found' });

  const {
    name,
    displayName,
    phone,
    dateOfBirth,
    gender,
    city,
    state,
    collegeId,
    course,
    yearOfStudy,
    enrollmentNumber,
    socialLinks,
    guardianName,
    guardianPhone,
    guardianConsentGiven,
    acceptedFairPlay,
  } = req.body;

  if (phone && phone !== user.phone) {
    const duplicatePhone = await prisma.user.findFirst({
      where: { phone, id: { not: user.id } },
    });
    if (duplicatePhone) {
      return res.status(409).json({
        error: 'One account per person: this phone number is already linked to another account.',
      });
    }
  }

  const parsedDob = dateOfBirth ? new Date(dateOfBirth) : user.dateOfBirth;
  const minor = isUnder18(parsedDob);
  if (minor && (!guardianName || !guardianPhone || !guardianConsentGiven)) {
    return res.status(400).json({
      error: 'Players under 18 require parent/guardian name, phone, and consent.',
    });
  }

  // Verified players changing name, DOB, or college require College Admin re-verification
  const needsReverification =
    user.playerProfile?.verificationStatus === 'VERIFIED' &&
    ((name && name !== user.name) ||
      (collegeId && collegeId !== user.playerProfile.collegeId) ||
      (dateOfBirth &&
        user.dateOfBirth &&
        new Date(dateOfBirth).toISOString().slice(0, 10) !==
          user.dateOfBirth.toISOString().slice(0, 10)));

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(name ? { name } : {}),
      ...(displayName !== undefined ? { displayName } : {}),
      ...(phone !== undefined ? { phone: phone || null } : {}),
      ...(dateOfBirth ? { dateOfBirth: parsedDob } : {}),
      ...(gender !== undefined ? { gender } : {}),
      ...(city !== undefined ? { city } : {}),
      ...(state !== undefined ? { state } : {}),
      ...(course !== undefined ? { course } : {}),
      ...(yearOfStudy !== undefined ? { yearOfStudy } : {}),
      ...(enrollmentNumber !== undefined ? { enrollmentNumber } : {}),
      ...(socialLinks ? { socialLinks } : {}),
      ...(guardianName !== undefined ? { guardianName } : {}),
      ...(guardianPhone !== undefined ? { guardianPhone } : {}),
      ...(guardianConsentGiven !== undefined ? { guardianConsentGiven: Boolean(guardianConsentGiven) } : {}),
      ...(acceptedFairPlay !== undefined ? { acceptedFairPlay: Boolean(acceptedFairPlay) } : {}),
    },
  });

  if (collegeId) {
    const college = await prisma.college.findUnique({ where: { id: collegeId } });
    if (!college) return res.status(404).json({ error: 'Selected college not found' });

    await prisma.player.upsert({
      where: { userId: user.id },
      update: {
        collegeId,
        fullName: updatedUser.name,
        displayName: updatedUser.displayName,
        email: updatedUser.email || '',
        phone: updatedUser.phone,
        studentRollNumber: updatedUser.enrollmentNumber,
        course: updatedUser.course,
        yearOfStudy: updatedUser.yearOfStudy,
        city: updatedUser.city,
        state: updatedUser.state,
        ...(needsReverification
          ? {
              verificationStatus: 'PENDING',
              verificationReason: 'Re-verification required after personal/college edit.',
            }
          : {}),
      },
      create: {
        userId: user.id,
        collegeId,
        fullName: updatedUser.name,
        displayName: updatedUser.displayName,
        email: updatedUser.email || '',
        phone: updatedUser.phone,
        studentRollNumber: updatedUser.enrollmentNumber,
        course: updatedUser.course,
        yearOfStudy: updatedUser.yearOfStudy,
        city: updatedUser.city,
        state: updatedUser.state,
        verificationStatus: 'PENDING',
      },
    });
  }

  return res.json({ updated: true, needsReverification });
});

// Encrypted Player Proof Upload (Player Guide §5)
router.post('/proofs', upload.single('file'), async (req, res) => {
  const category = String(req.body?.category || '');
  const consentAccepted = String(req.body?.consentAccepted || '') === 'true';

  if (!ALLOWED_CATEGORIES.has(category)) {
    return res.status(400).json({ error: 'Invalid proof category' });
  }
  if (!consentAccepted) {
    return res.status(400).json({
      error: 'You must accept the document privacy consent before uploading ID proofs.',
    });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'Proof file is required' });
  }
  if (!ALLOWED_PROOF_MIMES.has(req.file.mimetype)) {
    return res.status(400).json({ error: 'Accepted file types: JPG, PNG, or PDF only.' });
  }

  const sha256Hash = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
  const duplicateProof = await prisma.playerDocument.findFirst({
    where: { sha256Hash, userId: { not: req.user!.id } },
  });
  if (duplicateProof) {
    return res.status(409).json({
      error: 'Duplicate identity proof detected on another account. One account per person.',
    });
  }

  const ext = req.file.originalname.includes('.')
    ? `.${req.file.originalname.split('.').pop()}`
    : '.bin';
  const stored = await saveEncryptedFile(req.file.buffer, `player-${req.user!.id}-${category}`, ext);

  const doc = await prisma.playerDocument.create({
    data: {
      userId: req.user!.id,
      category,
      originalFilename: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      sha256Hash,
      storageKey: stored.storageKey,
      encryptionIv: stored.encryptionIv,
      encryptionTag: stored.encryptionTag,
      consentAccepted: true,
      status: 'SUBMITTED',
      retentionExpiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    },
  });

  const player = await prisma.player.findUnique({ where: { userId: req.user!.id } });
  if (player?.collegeId) {
    await notifyCollegeAdmins(
      [player.collegeId],
      'Player Identity Proof Uploaded',
      `${req.user!.name} uploaded ${category} for verification.`,
      'PLAYER_PROOF',
      '/campus-admin'
    );
  }

  return res.status(201).json({
    document: {
      id: doc.id,
      category: doc.category,
      originalFilename: doc.originalFilename,
      status: doc.status,
      createdAt: doc.createdAt,
    },
  });
});

// Decrypted Proof Download — uploader, their College Admin, or Super Admin ONLY; every view logged (§5)
router.get('/proofs/:docId', async (req, res) => {
  const doc = await prisma.playerDocument.findUnique({
    where: { id: req.params.docId },
    include: { user: { include: { playerProfile: true } } },
  });
  if (!doc) return res.status(404).json({ error: 'Proof not found' });

  const isOwner = doc.userId === req.user!.id;
  const isSuper = req.user!.role === 'SUPER_ADMIN';
  const isCollegeAdminOfPlayer =
    req.user!.role === 'COLLEGE_ADMIN' &&
    req.user!.collegeId &&
    doc.user.playerProfile?.collegeId === req.user!.collegeId;

  if (!isOwner && !isSuper && !isCollegeAdminOfPlayer) {
    return res.status(403).json({ error: 'Access denied to private identity proof.' });
  }
  if (isSuper && !req.user!.totpVerified) {
    return res.status(403).json({
      error: 'Two-factor authentication (TOTP) is required to view encrypted documents.',
    });
  }

  await recordAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: 'PLAYER_PROOF_VIEWED',
    entityType: 'PlayerDocument',
    entityId: doc.id,
    ipAddress: req.ip,
  });

  const plain = await readEncryptedFile(doc.storageKey, doc.encryptionIv, doc.encryptionTag);
  const safeName = doc.originalFilename.replace(/["\r\n]/g, '_');
  res.setHeader('Content-Type', doc.mimeType);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  return res.send(plain);
});

// Add/Update Game ID & In-Game Roles (Player Guide §6 & §7)
router.post('/games', upload.single('screenshot'), async (req, res) => {
  const { gameId, inGameId, inGameName, serverRegion, platform, currentRank, yearsExperience, primaryRole, secondaryRole } =
    req.body;
  if (!gameId || !inGameId || !inGameName) {
    return res.status(400).json({ error: 'gameId, inGameId, and inGameName are required' });
  }

  const normalizedId = String(inGameId).trim();
  const duplicate = await prisma.playerGameProfile.findFirst({
    where: {
      gameId,
      inGameId: normalizedId,
      userId: { not: req.user!.id },
    },
  });
  if (duplicate) {
    return res.status(409).json({
      error: 'This In-Game ID is already linked to another player account.',
    });
  }

  const existing = await prisma.playerGameProfile.findUnique({
    where: { userId_gameId: { userId: req.user!.id, gameId } },
  });
  if (existing?.status === 'LOCKED') {
    return res.status(409).json({
      error: 'Game ID is locked for an active tournament entry and cannot be changed.',
    });
  }

  let screenshotData: any = {};
  if (req.file) {
    const stored = await saveEncryptedFile(req.file.buffer, `game-${req.user!.id}-${gameId}`, '.png');
    screenshotData = {
      screenshotKey: stored.storageKey,
      screenshotIv: stored.encryptionIv,
      screenshotTag: stored.encryptionTag,
    };
  }

  const profile = await prisma.playerGameProfile.upsert({
    where: { userId_gameId: { userId: req.user!.id, gameId } },
    update: {
      inGameId: normalizedId,
      inGameName: String(inGameName).trim(),
      serverRegion: serverRegion || null,
      platform: platform || 'PC',
      currentRank: currentRank || null,
      yearsExperience: yearsExperience ? Number(yearsExperience) : null,
      primaryRole: primaryRole || null,
      secondaryRole: secondaryRole || null,
      status: 'UNVERIFIED',
      ...screenshotData,
    },
    create: {
      userId: req.user!.id,
      gameId,
      inGameId: normalizedId,
      inGameName: String(inGameName).trim(),
      serverRegion: serverRegion || null,
      platform: platform || 'PC',
      currentRank: currentRank || null,
      yearsExperience: yearsExperience ? Number(yearsExperience) : null,
      primaryRole: primaryRole || null,
      secondaryRole: secondaryRole || null,
      ...screenshotData,
    },
    include: { game: true },
  });

  // Sync onto Player record JSONB if player has linked college
  const player = await prisma.player.findUnique({ where: { userId: req.user!.id } });
  if (player) {
    const game = await prisma.game.findUnique({ where: { id: gameId } });
    if (game) {
      await prisma.player.update({
        where: { id: player.id },
        data: {
          gameIds: { ...(player.gameIds as any), [game.slug]: normalizedId },
          inGameRoles: { ...(player.inGameRoles as any), [game.slug]: primaryRole || '' },
        },
      });
    }
  }

  return res.status(201).json({ gameProfile: profile });
});

// College Teams Search (Player Guide §8)
router.get('/teams/college', async (req, res) => {
  const player = await prisma.player.findUnique({ where: { userId: req.user!.id } });
  if (!player) return res.json({ teams: [] });

  const teams = await prisma.team.findMany({
    where: { collegeId: player.collegeId, isDisbanded: false },
    include: {
      game: true,
      leaderPlayer: { select: { id: true, fullName: true, displayName: true } },
      members: {
        where: { status: { notIn: ['LEFT', 'REMOVED'] } },
        include: { player: { select: { id: true, fullName: true, displayName: true } } },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ teams });
});

// Player creates a team (becomes leader; awaits College Admin approval per §9)
router.post('/teams', async (req, res) => {
  const { name, gameId, description, logoUrl } = req.body;
  if (!name || !gameId) return res.status(400).json({ error: 'name and gameId required' });

  const player = await prisma.player.findUnique({ where: { userId: req.user!.id } });
  if (!player) return res.status(400).json({ error: 'Select your college in your profile first.' });

  const hasGame = await prisma.playerGameProfile.findUnique({
    where: { userId_gameId: { userId: req.user!.id, gameId } },
  });
  if (!hasGame) {
    return res.status(400).json({ error: 'Add your in-game ID for this game before forming a team.' });
  }

  const existingMembership = await prisma.teamMember.findFirst({
    where: {
      playerId: player.id,
      status: { in: ['ACTIVE', 'SUBSTITUTE', 'LOCKED'] },
      team: { gameId, isDisbanded: false },
    },
  });
  if (existingMembership) {
    return res.status(409).json({ error: 'You are already in a team for this game.' });
  }

  const joinCode = `GW-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const team = await prisma.team.create({
    data: {
      collegeId: player.collegeId,
      gameId,
      name: String(name).trim(),
      description: description || null,
      logoUrl: logoUrl ? String(logoUrl).trim() : null,
      joinCode,
      leaderPlayerId: player.id,
      isApproved: false,
      members: {
        create: {
          playerId: player.id,
          slotType: 'STARTER',
          status: 'ACTIVE',
          inGameRole: hasGame.primaryRole,
        },
      },
    },
    include: { game: true, members: true },
  });

  await notifyCollegeAdmins(
    [player.collegeId],
    `New Team Created: ${team.name}`,
    `${player.fullName} created team "${team.name}" (${team.game.name}) awaiting college review.`,
    'TEAM_CREATED',
    '/college-admin'
  );

  return res.status(201).json({ team });
});

// Player requests to join a team in their college OR joins via joinCode
router.post('/teams/request-join', async (req, res) => {
  const { teamId, joinCode } = req.body;
  const player = await prisma.player.findUnique({ where: { userId: req.user!.id } });
  if (!player) return res.status(400).json({ error: 'Complete your college profile first.' });

  const team = teamId
    ? await prisma.team.findUnique({ where: { id: teamId } })
    : await prisma.team.findUnique({ where: { joinCode: String(joinCode || '').trim() } });

  if (!team || team.isDisbanded) return res.status(404).json({ error: 'Team not found' });
  if (team.collegeId !== player.collegeId) {
    return res.status(403).json({ error: 'You can only join teams from your own college.' });
  }
  if (team.rosterLocked) {
    return res.status(409).json({ error: 'Team roster is locked.' });
  }

  const hasGame = await prisma.playerGameProfile.findUnique({
    where: { userId_gameId: { userId: req.user!.id, gameId: team.gameId } },
  });
  if (!hasGame) {
    return res.status(400).json({ error: 'Add your game ID for this title before joining.' });
  }

  const alreadyInGame = await prisma.teamMember.findFirst({
    where: {
      playerId: player.id,
      status: { in: ['ACTIVE', 'SUBSTITUTE', 'LOCKED'] },
      team: { gameId: team.gameId, isDisbanded: false },
    },
  });
  if (alreadyInGame) {
    return res.status(409).json({ error: 'One team per game: you are already on a roster for this game.' });
  }

  const membership = await prisma.teamMember.upsert({
    where: { teamId_playerId: { teamId: team.id, playerId: player.id } },
    update: { status: joinCode ? 'ACTIVE' : 'REQUESTED', inGameRole: hasGame.primaryRole },
    create: {
      teamId: team.id,
      playerId: player.id,
      slotType: 'STARTER',
      status: joinCode ? 'ACTIVE' : 'REQUESTED',
      inGameRole: hasGame.primaryRole,
    },
  });

  if (team.leaderPlayerId && team.leaderPlayerId !== player.id) {
    const leader = await prisma.player.findUnique({
      where: { id: team.leaderPlayerId },
      select: { userId: true, email: true },
    });
    if (leader) {
      await dispatchNotification({
        userId: leader.userId ?? undefined,
        email: leader.email,
        title: joinCode ? `Player Joined ${team.name}` : `Join Request for ${team.name}`,
        message: joinCode
          ? `${player.fullName} joined your team "${team.name}" using the join code.`
          : `${player.fullName} requested to join your team "${team.name}". Review it from your dashboard.`,
        category: 'TEAM_JOIN_REQUEST',
        link: '/dashboard',
      });
    }
  }

  return res.status(201).json({ membership });
});

// Team Leader: update team logo before roster lock
router.patch('/teams/:teamId/logo', async (req, res) => {
  const player = await prisma.player.findUnique({ where: { userId: req.user!.id } });
  if (!player) return res.status(403).json({ error: 'Player record not found' });

  const team = await prisma.team.findUnique({ where: { id: req.params.teamId } });
  if (!team) return res.status(404).json({ error: 'Team not found' });
  if (team.leaderPlayerId !== player.id) {
    return res.status(403).json({ error: 'Only the team leader can update the team logo.' });
  }
  if (team.rosterLocked) {
    return res.status(409).json({ error: 'Locked rosters cannot be edited by the team leader.' });
  }

  const logoUrl = req.body?.logoUrl ? String(req.body.logoUrl).trim() : null;
  const updated = await prisma.team.update({
    where: { id: team.id },
    data: { logoUrl },
  });
  return res.json({ team: updated });
});

// Team Leader controls (Player Guide §9)
router.post('/teams/:teamId/leader-action', async (req, res) => {
  const player = await prisma.player.findUnique({ where: { userId: req.user!.id } });
  if (!player) return res.status(403).json({ error: 'Player record not found' });

  const team = await prisma.team.findUnique({ where: { id: req.params.teamId } });
  if (!team) return res.status(404).json({ error: 'Team not found' });
  if (team.leaderPlayerId !== player.id) {
    return res.status(403).json({ error: 'Only the team leader can perform this action.' });
  }
  if (team.rosterLocked) {
    return res.status(409).json({ error: 'Locked rosters cannot be edited by the team leader.' });
  }

  const { action, targetPlayerId, slotType, inGameRole } = req.body;
  if (action === 'APPROVE_MEMBER') {
    await prisma.teamMember.update({
      where: { teamId_playerId: { teamId: team.id, playerId: targetPlayerId } },
      data: { status: 'ACTIVE', slotType: slotType || 'STARTER', ...(inGameRole ? { inGameRole } : {}) },
    });
  } else if (action === 'REMOVE_MEMBER') {
    await prisma.teamMember.update({
      where: { teamId_playerId: { teamId: team.id, playerId: targetPlayerId } },
      data: { status: 'REMOVED' },
    });
  } else if (action === 'TRANSFER_LEADERSHIP') {
    await prisma.team.update({
      where: { id: team.id },
      data: { leaderPlayerId: targetPlayerId },
    });
  }

  if (targetPlayerId && ['APPROVE_MEMBER', 'REMOVE_MEMBER', 'TRANSFER_LEADERSHIP'].includes(action)) {
    const targetPlayer = await prisma.player.findUnique({
      where: { id: targetPlayerId },
      select: { userId: true, email: true },
    });
    if (targetPlayer) {
      const actionTitle =
        action === 'APPROVE_MEMBER'
          ? `Approved for ${team.name}`
          : action === 'REMOVE_MEMBER'
            ? `Removed from ${team.name}`
            : `Team Leadership Transferred: ${team.name}`;
      const actionMsg =
        action === 'APPROVE_MEMBER'
          ? `You have been approved to join team "${team.name}".`
          : action === 'REMOVE_MEMBER'
            ? `You have been removed from team "${team.name}" by the team leader.`
            : `You are now the Team Leader of "${team.name}".`;
      await dispatchNotification({
        userId: targetPlayer.userId ?? undefined,
        email: targetPlayer.email,
        title: actionTitle,
        message: actionMsg,
        category: 'TEAM_ROSTER',
        link: '/dashboard',
      });
    }
  }

  return res.json({ ok: true });
});

// Player leaves team before roster lock
router.post('/teams/:teamId/leave', async (req, res) => {
  const player = await prisma.player.findUnique({ where: { userId: req.user!.id } });
  if (!player) return res.status(404).json({ error: 'Player not found' });

  const team = await prisma.team.findUnique({ where: { id: req.params.teamId } });
  if (!team) return res.status(404).json({ error: 'Team not found' });
  if (team.rosterLocked) {
    return res.status(409).json({
      error: 'Roster is locked; contact your College Admin to request roster changes.',
    });
  }

  await prisma.teamMember.update({
    where: { teamId_playerId: { teamId: team.id, playerId: player.id } },
    data: { status: 'LEFT' },
  });

  return res.json({ left: true });
});

export default router;

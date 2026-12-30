import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import multer from 'multer';
import { z } from 'zod';
import { sponsorInquirySchema, DEFAULT_OPEN_DECISIONS } from '../shared';
import { prisma } from '../lib/prisma';
import { cacheGetOrSet } from '../lib/cache';
import { verifyTurnstileToken } from '../services/turnstile.service';
import { dispatchNotification, notifyAllSuperAdmins } from '../services/notifications.service';
import { generateCalendarIcs } from '../services/pdf.service';
import { savePublicMedia } from '../services/storage.service';

const router = Router();

const sponsorUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/svg+xml',
      'application/pdf',
    ]);
    if (!allowed.has(file.mimetype)) {
      cb(new Error('Only JPG, PNG, WebP, SVG, or PDF files are allowed.'));
      return;
    }
    cb(null, true);
  },
});

const sponsorLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 15,
});

router.get('/overview', async (_req, res) => {
  const payload = await cacheGetOrSet('pub:overview', 60, async () => {
    const [activeSeason, games, tournaments, collegesCount, contentItems, settingsRows] =
      await Promise.all([
        prisma.season.findFirst({
          where: { status: { in: ['PUBLISHED', 'RUNNING'] } },
          orderBy: { startDate: 'desc' },
        }),
        prisma.game.findMany({ where: { isRetired: false }, orderBy: { name: 'asc' } }),
        prisma.tournament.findMany({
          where: { isApproved: true },
          include: {
            game: { select: { id: true, slug: true, name: true, logoUrl: true } },
            _count: { select: { entries: true, matches: true } },
          },
          orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
          take: 8,
        }),
        prisma.college.count({ where: { isPublicLive: true, status: 'APPROVED' } }),
        prisma.contentItem.findMany({
          where: { isPublished: true, kind: { in: ['NEWS', 'FAQ'] } },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.platformSetting.findMany({
          where: { key: { in: ['open_decisions', 'about_images'] } },
        }),
      ]);

    const news = contentItems.filter((c) => c.kind === 'NEWS').slice(0, 4);
    const faqs = contentItems.filter((c) => c.kind === 'FAQ').reverse();
    const settingsMap = new Map(settingsRows.map((s) => [s.key, s.value]));

    return {
      activeSeason,
      games,
      tournaments,
      stats: {
        liveColleges: collegesCount,
        activeGames: games.length,
        scheduledTournaments: tournaments.length,
      },
      news,
      faqs,
      openDecisions: settingsMap.get('open_decisions') ?? DEFAULT_OPEN_DECISIONS,
      aboutImages: settingsMap.get('about_images') ?? {},
    };
  });

  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
  return res.json(payload);
});

router.get('/colleges', async (req, res) => {
  const search = String(req.query.q || '').trim();
  const state = String(req.query.state || '').trim();
  const cacheKey = `pub:colleges:${search.toLowerCase()}:${state.toLowerCase()}`;
  const payload = await cacheGetOrSet(cacheKey, 30, async () => {
    const [colleges, aboutImagesSetting] = await Promise.all([
      prisma.college.findMany({
        where: {
          isPublicLive: true,
          status: 'APPROVED',
          ...(search
            ? {
                OR: [
                  { name: { contains: search } },
                  { city: { contains: search } },
                  { state: { contains: search } },
                  { affiliatedUniversity: { contains: search } },
                ],
              }
            : {}),
          ...(state ? { state: { equals: state } } : {}),
        },
        select: {
          id: true,
          slug: true,
          name: true,
          type: true,
          affiliatedUniversity: true,
          city: true,
          state: true,
          officialWebsite: true,
          logoUrl: true,
          description: true,
          adminUser: {
            select: { name: true },
          },
          _count: { select: { teams: true, players: true } },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.platformSetting.findUnique({ where: { key: 'about_images' } }),
    ]);
    const aboutImages = (aboutImagesSetting?.value as Record<string, string>) || {};
    return { colleges, collegesBanner: aboutImages.collegesBanner || null };
  });
  res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
  return res.json(payload);
});

router.get('/colleges/:slug', async (req, res) => {
  const college = await prisma.college.findFirst({
    where: { slug: req.params.slug, isPublicLive: true, status: 'APPROVED' },
    select: {
      id: true,
      slug: true,
      name: true,
      type: true,
      affiliatedUniversity: true,
      city: true,
      state: true,
      officialWebsite: true,
      description: true,
      logoUrl: true,
      bannerUrl: true,
      socialLinks: true,
      publicContactEmail: true,
      teams: {
        where: { isDisbanded: false },
        include: { game: { select: { name: true, shortCode: true } }, _count: { select: { members: true } } },
      },
      tournamentEntries: {
        where: { status: { in: ['APPROVED', 'QUALIFIED_ACCEPTED'] } },
        include: { tournament: { include: { game: true } }, team: true },
      },
    },
  });
  if (!college) return res.status(404).json({ error: 'College not found' });
  return res.json({ college });
});

router.get('/games/:slug', async (req, res) => {
  const slug = String(req.params.slug);
  const payload = await cacheGetOrSet(`pub:game:${slug}`, 60, async () => {
    const game = await prisma.game.findFirst({
      where: {
        OR: [{ slug }, { id: slug }],
        isRetired: false,
      },
    });
    if (!game) return null;

    const now = new Date();
    const tournaments = await prisma.tournament.findMany({
      where: { gameId: game.id, isApproved: true },
      include: {
        game: { select: { id: true, slug: true, name: true, logoUrl: true } },
        season: { select: { id: true, name: true } },
        hostCollege: { select: { id: true, name: true, city: true } },
        _count: { select: { entries: true, matches: true } },
        matches: {
          where: { status: { in: ['COMPLETED', 'LOCKED'] } },
          include: {
            teamA: { select: { id: true, name: true } },
            teamB: { select: { id: true, name: true } },
            winnerTeam: { select: { id: true, name: true } },
          },
          orderBy: [{ roundNumber: 'desc' }, { matchNumber: 'desc' }],
          take: 3,
        },
      },
      orderBy: { startDate: 'desc' },
    });

    const previousTournaments = tournaments.filter(
      (t) => t.status === 'COMPLETED' || t.status === 'CANCELLED' || new Date(t.endDate) < now
    );
    const activeTournaments = tournaments.filter(
      (t) => t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && new Date(t.endDate) >= now
    );

    return {
      game,
      activeTournaments,
      previousTournaments,
    };
  });

  if (!payload) return res.status(404).json({ error: 'Game not found' });
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
  return res.json(payload);
});

router.get('/tournaments', async (req, res) => {
  const level = req.query.level ? String(req.query.level) : undefined;
  const gameId = req.query.gameId ? String(req.query.gameId) : undefined;
  const payload = await cacheGetOrSet(
    `pub:tournaments:${level || 'all'}:${gameId || 'all'}`,
    45,
    async () => {
      const tournaments = await prisma.tournament.findMany({
        where: {
          isApproved: true,
          ...(level ? { level: level as any } : {}),
          ...(gameId ? { gameId } : {}),
        },
        include: {
          game: { select: { id: true, slug: true, name: true, logoUrl: true, teamSize: true } },
          season: { select: { id: true, name: true, status: true } },
          _count: { select: { entries: true, matches: true } },
        },
        orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
      });
      return { tournaments };
    }
  );
  res.setHeader('Cache-Control', 'public, s-maxage=45, stale-while-revalidate=90');
  return res.json(payload);
});

router.get('/tournaments/:id', async (req, res) => {
  const tournament = await prisma.tournament.findUnique({
    where: { id: req.params.id },
    include: {
      game: true,
      season: true,
      hostCollege: { select: { id: true, name: true, slug: true, city: true } },
      entries: {
        where: { status: { in: ['APPROVED', 'QUALIFIED_ACCEPTED'] } },
        include: {
          college: { select: { id: true, name: true, slug: true, city: true, state: true } },
          team: { select: { id: true, name: true, logoUrl: true } },
        },
        orderBy: { seed: 'asc' },
      },
      groups: {
        orderBy: { order: 'asc' },
        include: {
          teams: {
            orderBy: [{ rank: 'asc' }, { points: 'desc' }, { seed: 'asc' }],
            include: {
              team: {
                select: {
                  id: true,
                  name: true,
                  logoUrl: true,
                  college: { select: { id: true, name: true, slug: true, city: true } },
                },
              },
            },
          },
          matches: {
            orderBy: [{ roundNumber: 'asc' }, { matchNumber: 'asc' }],
            include: {
              teamA: { select: { id: true, name: true, logoUrl: true, college: { select: { name: true, slug: true } } } },
              teamB: { select: { id: true, name: true, logoUrl: true, college: { select: { name: true, slug: true } } } },
              winnerTeam: { select: { id: true, name: true } },
            },
          },
        },
      },
      stages: {
        orderBy: { order: 'asc' },
        include: {
          teams: {
            include: {
              team: {
                select: {
                  id: true,
                  name: true,
                  college: { select: { id: true, name: true, slug: true, city: true } },
                },
              },
            },
            orderBy: [{ seed: 'asc' }, { points: 'desc' }, { wins: 'desc' }, { createdAt: 'asc' }],
          },
          matches: {
            include: {
              teamA: { select: { id: true, name: true, college: { select: { name: true, slug: true } } } },
              teamB: { select: { id: true, name: true, college: { select: { name: true, slug: true } } } },
              winnerTeam: { select: { id: true, name: true } },
            },
            orderBy: [{ roundNumber: 'asc' }, { matchNumber: 'asc' }],
          },
        },
      },
      matches: {
        include: {
          teamA: { select: { id: true, name: true, logoUrl: true, college: { select: { name: true, slug: true } } } },
          teamB: { select: { id: true, name: true, logoUrl: true, college: { select: { name: true, slug: true } } } },
          winnerTeam: { select: { id: true, name: true } },
          participants: {
            orderBy: { placement: 'asc' },
            include: {
              team: { select: { id: true, name: true, logoUrl: true } },
            },
          },
        },
        orderBy: [{ bracketType: 'asc' }, { roundNumber: 'asc' }, { matchNumber: 'asc' }],
      },
      sponsorApplications: {
        where: { status: { in: ['APPROVED', 'ACTIVE', 'LIVE'] } },
        select: {
          id: true,
          companyName: true,
          tier: true,
          supportType: true,
          offerDescription: true,
          logoUrl: true,
          websiteUrl: true,
          placementConfig: true,
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  if (!tournament) return res.status(404).json({ error: 'Tournament not found' });

  const sponsors = tournament.sponsorApplications || [];
  if (sponsors.length) {
    prisma.sponsorApplication
      .updateMany({
        where: { id: { in: sponsors.map((s) => s.id) } },
        data: { impressionsCount: { increment: 1 } },
      })
      .catch(() => {});
  }

  return res.json({ tournament: { ...tournament, sponsors } });
});

router.get('/leaderboards', async (req, res) => {
  const gameId = req.query.gameId ? String(req.query.gameId) : undefined;
  const payload = await cacheGetOrSet(`pub:leaderboards:${gameId || 'all'}`, 60, async () => {
    const teams = await prisma.team.findMany({
      where: {
        isDisbanded: false,
        ...(gameId ? { gameId } : {}),
        college: { isPublicLive: true },
      },
      include: {
        college: { select: { id: true, name: true, slug: true, city: true, state: true } },
        game: { select: { id: true, name: true, shortCode: true } },
        _count: { select: { matchesWon: true, entries: true } },
      },
      orderBy: { matchesWon: { _count: 'desc' } },
      take: 50,
    });
    return { leaderboard: teams };
  });
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
  return res.json(payload);
});

router.get('/calendar', async (req, res) => {
  const { month, gameId, level, city, state } = req.query;
  const cacheKey = `pub:calendar:${month || ''}:${gameId || ''}:${level || ''}:${city || ''}:${state || ''}`;
  const payload = await cacheGetOrSet(cacheKey, 60, async () => {
    const settings = await prisma.platformSetting.findUnique({ where: { key: 'open_decisions' } });
    const openDecisions = (settings?.value as any) || DEFAULT_OPEN_DECISIONS;

    const allowedSeasonStatuses = openDecisions.showTentativeCalendarBeforeConfirmed
      ? ['PLANNING', 'CONFIRMED', 'PUBLISHED', 'RUNNING', 'COMPLETED']
      : ['CONFIRMED', 'PUBLISHED', 'RUNNING', 'COMPLETED'];

    const tournaments = await prisma.tournament.findMany({
      where: {
        isApproved: true,
        season: { status: { in: allowedSeasonStatuses as any } },
        ...(gameId ? { gameId: String(gameId) } : {}),
        ...(level ? { level: String(level) as any } : {}),
        ...(city ? { city: { contains: String(city) } } : {}),
        ...(state ? { state: { contains: String(state) } } : {}),
      },
      include: {
        game: { select: { id: true, slug: true, name: true, logoUrl: true } },
        season: { select: { id: true, name: true, status: true } },
      },
      orderBy: { startDate: 'asc' },
    });

    const filtered = month
      ? tournaments.filter((t) => new Date(t.startDate).toISOString().startsWith(String(month)))
      : tournaments;

    return { tournaments: filtered };
  });

  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
  return res.json(payload);
});

router.get('/calendar.ics', async (_req, res) => {
  const ics = await cacheGetOrSet('pub:calendar.ics', 60, async () => {
    const tournaments = await prisma.tournament.findMany({
      where: { isApproved: true, isCancelled: false },
      include: { game: true },
      orderBy: { startDate: 'asc' },
    });
    return generateCalendarIcs(tournaments);
  });
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="college-esports-season.ics"');
  return res.send(ics);
});

router.post('/sponsors/otp', sponsorLimiter, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!z.string().email().safeParse(email).success) {
    return res.status(400).json({ error: 'Valid contact email is required.' });
  }

  const rawCode =
    process.env.NODE_ENV === 'test' ? '123456' : String(crypto.randomInt(100000, 999999));
  const codeHash = await bcrypt.hash(rawCode, 8);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  await prisma.otpCode.create({
    data: { identifier: `sponsor:${email}`, channel: 'EMAIL', codeHash, expiresAt },
  });

  await dispatchNotification({
    email,
    title: 'GodLike Warriors Sponsor Email Verification Code',
    message: `Your sponsor application verification code is ${rawCode}. Valid for 15 minutes.`,
    category: 'SPONSOR_OTP',
  });

  return res.json({
    sent: true,
    expiresAt,
    ...(process.env.NODE_ENV === 'test' ? { devCode: rawCode } : {}),
  });
});

router.post('/sponsors/upload', sponsorLimiter, sponsorUpload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'File is required.' });
  }
  const uploaded = await savePublicMedia({
    buffer: req.file.buffer,
    folder: 'sponsors',
    originalFilename: req.file.originalname,
    mimeType: req.file.mimetype,
  });
  return res.status(201).json(uploaded);
});

router.get('/sponsors/live', async (req, res) => {
  const tournamentId = req.query.tournamentId ? String(req.query.tournamentId) : undefined;
  const payload = await cacheGetOrSet(`pub:sponsors:live:${tournamentId || 'all'}`, 60, async () => {
    const sponsors = await prisma.sponsorApplication.findMany({
      where: {
        status: { in: ['APPROVED', 'ACTIVE', 'LIVE'] },
        ...(tournamentId ? { tournamentId } : {}),
      },
      select: {
        id: true,
        companyName: true,
        applicantType: true,
        tier: true,
        scope: true,
        supportType: true,
        offerDescription: true,
        logoUrl: true,
        websiteUrl: true,
        tournament: { select: { id: true, name: true, level: true, game: { select: { name: true } } } },
      },
      orderBy: [{ createdAt: 'desc' }],
    });
    return { sponsors };
  });
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
  return res.json(payload);
});

router.post('/sponsors/:id/click', async (req, res) => {
  await prisma.sponsorApplication.updateMany({
    where: { id: req.params.id, status: { in: ['APPROVED', 'ACTIVE', 'LIVE'] } },
    data: { clicksCount: { increment: 1 } },
  });
  return res.json({ ok: true });
});

router.post('/sponsors/apply', sponsorLimiter, async (req, res) => {
  const parsed = sponsorInquirySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const d = parsed.data;
  if (!d.acceptedPolicy) {
    return res.status(400).json({ error: 'You must accept the sponsor terms and content policy.' });
  }

  const turnstileOk = await verifyTurnstileToken(d.turnstileToken, req.ip);
  if (!turnstileOk) {
    return res.status(400).json({ error: 'Turnstile spam check failed' });
  }

  let emailVerified = false;
  if (d.otpCode) {
    const latestOtp = await prisma.otpCode.findFirst({
      where: {
        identifier: `sponsor:${d.contactEmail}`,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!latestOtp || !(await bcrypt.compare(d.otpCode, latestOtp.codeHash))) {
      return res.status(400).json({ error: 'Invalid or expired email verification code.' });
    }
    await prisma.otpCode.update({ where: { id: latestOtp.id }, data: { usedAt: new Date() } });
    emailVerified = true;
  }

  const application = await prisma.sponsorApplication.create({
    data: {
      companyName: d.companyName,
      applicantType: d.applicantType,
      contactName: d.contactName,
      contactEmail: d.contactEmail,
      contactPhone: d.contactPhone,
      emailVerified,
      websiteUrl: d.websiteUrl || null,
      scope: d.scope,
      tournamentId: d.tournamentId || null,
      tournamentIds: d.tournamentIds || [],
      targetLevel: d.targetLevel || null,
      targetGameId: d.targetGameId || null,
      tier: d.tier,
      supportType: d.supportType,
      offerDescription: d.offerDescription || null,
      estimatedValueInr: d.estimatedValueInr ?? null,
      requestedBenefits: d.requestedBenefits || null,
      logoUrl: d.logoUrl || null,
      brandGuidelinesUrl: d.brandGuidelinesUrl || null,
      acceptedPolicy: d.acceptedPolicy,
      notes: d.notes || null,
      status: 'SUBMITTED',
    },
    include: { tournament: { select: { id: true, name: true } } },
  });

  const frontendBase = (process.env.FRONTEND_URL || '').split(',')[0].trim().replace(/\/$/, '');
  const trackerUrl = `${frontendBase}/sponsors/track/${application.trackingToken}`;

  await dispatchNotification({
    email: application.contactEmail,
    title: `Sponsor Application Received — ${application.companyName}`,
    message: [
      `Thank you for applying to sponsor ${application.tournament?.name || 'GodLike Warriors'} (${application.tier} tier).`,
      '',
      `Status: SUBMITTED`,
      `Track your application, reply to reviewer questions, upload brand assets, or sign the agreement here:`,
      trackerUrl,
    ].join('\n'),
    category: 'SPONSOR_APPLICATION',
  });

  await notifyAllSuperAdmins(
    'New Sponsor Application',
    `${d.companyName} applied for ${d.tier} sponsorship (${d.supportType})${application.tournament ? ` on ${application.tournament.name}` : ''}.`,
    'SPONSOR',
    '/super-admin/sponsors'
  );

  return res.status(201).json({
    application: {
      id: application.id,
      trackingToken: application.trackingToken,
      status: application.status,
      companyName: application.companyName,
      tier: application.tier,
      trackerPath: `/sponsors/track/${application.trackingToken}`,
    },
  });
});

router.get('/sponsors/track/:token', async (req, res) => {
  const application = await prisma.sponsorApplication.findUnique({
    where: { trackingToken: req.params.token },
    select: {
      id: true,
      trackingToken: true,
      companyName: true,
      applicantType: true,
      contactName: true,
      contactEmail: true,
      websiteUrl: true,
      scope: true,
      tier: true,
      supportType: true,
      offerDescription: true,
      estimatedValueInr: true,
      requestedBenefits: true,
      logoUrl: true,
      brandGuidelinesUrl: true,
      status: true,
      reviewerQuestion: true,
      applicantReply: true,
      reviewReason: true,
      agreementNotes: true,
      agreementSignedAt: true,
      agreementSignerName: true,
      deliveryStatus: true,
      impressionsCount: true,
      clicksCount: true,
      createdAt: true,
      updatedAt: true,
      tournament: {
        select: { id: true, name: true, level: true, startDate: true, endDate: true, game: { select: { name: true } } },
      },
    },
  });
  if (!application) return res.status(404).json({ error: 'Sponsor application not found' });
  return res.json({ application });
});

router.post('/sponsors/track/:token/respond', async (req, res) => {
  const existing = await prisma.sponsorApplication.findUnique({
    where: { trackingToken: req.params.token },
  });
  if (!existing) return res.status(404).json({ error: 'Sponsor application not found' });

  const { applicantReply, logoUrl, brandGuidelinesUrl, signAgreement, agreementSignerName, withdraw, withdrawReason } =
    req.body || {};

  const data: Record<string, any> = {};
  if (typeof applicantReply === 'string' && applicantReply.trim()) {
    data.applicantReply = applicantReply.trim();
    if (existing.status === 'NEEDS_INFO') {
      data.status = 'UNDER_REVIEW';
    }
  }
  if (typeof logoUrl === 'string' && logoUrl.trim()) {
    data.logoUrl = logoUrl.trim();
    if (existing.status === 'AGREEMENT_SIGNED') {
      data.status = 'ASSETS_RECEIVED';
    }
  }
  if (typeof brandGuidelinesUrl === 'string' && brandGuidelinesUrl.trim()) {
    data.brandGuidelinesUrl = brandGuidelinesUrl.trim();
  }
  if (signAgreement && typeof agreementSignerName === 'string' && agreementSignerName.trim().length >= 2) {
    data.agreementSignedAt = new Date();
    data.agreementSignerName = agreementSignerName.trim();
    if (existing.status === 'APPROVED') {
      data.status = existing.logoUrl ? 'ASSETS_RECEIVED' : 'AGREEMENT_SIGNED';
    }
  }
  if (withdraw) {
    data.status = 'WITHDRAWN';
    data.reviewReason = String(withdrawReason || 'Withdrawn by applicant').trim();
  }

  const updated = await prisma.sponsorApplication.update({
    where: { id: existing.id },
    data,
  });

  await notifyAllSuperAdmins(
    'Sponsor Application Updated by Applicant',
    `${existing.companyName} updated their sponsor application (${updated.status}).`,
    'SPONSOR',
    '/super-admin/sponsors'
  );

  return res.json({ application: updated });
});

const subscribeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
});

const subscribeSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
});

router.post('/subscribe', subscribeLimiter, async (req, res) => {
  const parsed = subscribeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Valid email required' });
  }

  const email = parsed.data.email;
  await prisma.newsletterSubscriber.upsert({
    where: { email },
    update: { isActive: true },
    create: { email, isActive: true },
  });

  await dispatchNotification({
    email,
    title: 'Subscribed to GodLike Warriors Updates',
    message:
      'You are now subscribed to GodLike Warriors! You will receive email alerts whenever new seasons, qualifiers, and tournaments go live.',
    category: 'NEWSLETTER',
  });

  return res.status(201).json({
    subscribed: true,
    message: 'Subscribed! Check your inbox for confirmation and upcoming tournament alerts.',
  });
});

router.post('/unsubscribe', async (req, res) => {
  const parsed = subscribeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid email required' });
  }
  await prisma.newsletterSubscriber.updateMany({
    where: { email: parsed.data.email },
    data: { isActive: false },
  });
  return res.json({ unsubscribed: true });
});

export default router;

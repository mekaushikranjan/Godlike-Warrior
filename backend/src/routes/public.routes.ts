import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { sponsorInquirySchema, DEFAULT_OPEN_DECISIONS } from '../shared';
import { prisma } from '../lib/prisma';
import { verifyTurnstileToken } from '../services/turnstile.service';
import { dispatchNotification, notifyAllSuperAdmins } from '../services/notifications.service';
import { generateCalendarIcs } from '../services/pdf.service';

const router = Router();

const sponsorLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 15,
});

router.get('/overview', async (_req, res) => {
  const [activeSeason, games, tournaments, collegesCount, news, faqs, settings, aboutImagesSetting] =
    await Promise.all([
      prisma.season.findFirst({
        where: { status: { in: ['PUBLISHED', 'RUNNING'] } },
        orderBy: { startDate: 'desc' },
      }),
      prisma.game.findMany({ where: { isRetired: false }, orderBy: { name: 'asc' } }),
      prisma.tournament.findMany({
        where: { isApproved: true },
        include: { game: true, _count: { select: { entries: true, matches: true } } },
        orderBy: { startDate: 'asc' },
        take: 8,
      }),
      prisma.college.count({ where: { isPublicLive: true, status: 'APPROVED' } }),
      prisma.contentItem.findMany({
        where: { isPublished: true, kind: 'NEWS' },
        orderBy: { createdAt: 'desc' },
        take: 4,
      }),
      prisma.contentItem.findMany({
        where: { isPublished: true, kind: 'FAQ' },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.platformSetting.findUnique({ where: { key: 'open_decisions' } }),
      prisma.platformSetting.findUnique({ where: { key: 'about_images' } }),
    ]);

  return res.json({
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
    openDecisions: settings?.value ?? DEFAULT_OPEN_DECISIONS,
    aboutImages: aboutImagesSetting?.value ?? {},
  });
});

router.get('/colleges', async (req, res) => {
  const search = String(req.query.q || '').trim();
  const state = String(req.query.state || '').trim();
  const colleges = await prisma.college.findMany({
    where: {
      isPublicLive: true,
      status: 'APPROVED',
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { city: { contains: search, mode: 'insensitive' } },
              { state: { contains: search, mode: 'insensitive' } },
              { affiliatedUniversity: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(state ? { state: { equals: state, mode: 'insensitive' } } : {}),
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
  });
  return res.json({ colleges });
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
  const game = await prisma.game.findFirst({
    where: {
      OR: [{ slug: req.params.slug }, { id: req.params.slug }],
      isRetired: false,
    },
  });
  if (!game) return res.status(404).json({ error: 'Game not found' });

  const now = new Date();
  const tournaments = await prisma.tournament.findMany({
    where: { gameId: game.id, isApproved: true },
    include: {
      game: true,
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

  return res.json({
    game,
    activeTournaments,
    previousTournaments,
  });
});

router.get('/tournaments', async (req, res) => {
  const level = req.query.level ? String(req.query.level) : undefined;
  const gameId = req.query.gameId ? String(req.query.gameId) : undefined;
  const tournaments = await prisma.tournament.findMany({
    where: {
      isApproved: true,
      ...(level ? { level: level as any } : {}),
      ...(gameId ? { gameId } : {}),
    },
    include: {
      game: true,
      season: { select: { id: true, name: true, status: true } },
      _count: { select: { entries: true, matches: true } },
    },
    orderBy: { startDate: 'asc' },
  });
  return res.json({ tournaments });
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
          team: { select: { id: true, name: true } },
        },
        orderBy: { seed: 'asc' },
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
  });
  if (!tournament) return res.status(404).json({ error: 'Tournament not found' });
  return res.json({ tournament });
});

router.get('/leaderboards', async (req, res) => {
  const gameId = req.query.gameId ? String(req.query.gameId) : undefined;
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
  return res.json({ leaderboard: teams });
});

router.get('/calendar', async (req, res) => {
  const { month, gameId, level, city, state } = req.query;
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
      ...(city ? { city: { contains: String(city), mode: 'insensitive' } } : {}),
      ...(state ? { state: { contains: String(state), mode: 'insensitive' } } : {}),
    },
    include: { game: true, season: { select: { id: true, name: true, status: true } } },
    orderBy: { startDate: 'asc' },
  });

  const filtered = month
    ? tournaments.filter((t) => new Date(t.startDate).toISOString().startsWith(String(month)))
    : tournaments;

  return res.json({ tournaments: filtered });
});

router.get('/calendar.ics', async (_req, res) => {
  const tournaments = await prisma.tournament.findMany({
    where: { isApproved: true, isCancelled: false },
    include: { game: true },
    orderBy: { startDate: 'asc' },
  });
  const ics = generateCalendarIcs(tournaments);
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="college-esports-season.ics"');
  return res.send(ics);
});

router.post('/sponsors/apply', sponsorLimiter, async (req, res) => {
  const parsed = sponsorInquirySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const turnstileOk = await verifyTurnstileToken(parsed.data.turnstileToken, req.ip);
  if (!turnstileOk) {
    return res.status(400).json({ error: 'Turnstile spam check failed' });
  }

  const application = await prisma.sponsorApplication.create({
    data: {
      companyName: parsed.data.companyName,
      contactName: parsed.data.contactName,
      contactEmail: parsed.data.contactEmail,
      contactPhone: parsed.data.contactPhone,
      tier: parsed.data.tier,
      tournamentId: parsed.data.tournamentId || null,
      notes: parsed.data.notes || null,
    },
  });

  await notifyAllSuperAdmins(
    'New Sponsor Application',
    `${parsed.data.companyName} applied for ${parsed.data.tier} sponsorship.`,
    'SPONSOR',
    '/super-admin/sponsors'
  );

  return res.status(201).json({ application });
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

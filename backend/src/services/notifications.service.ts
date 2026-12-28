import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { Resend } from 'resend';
import { prisma } from '../lib/prisma';
import { emitUserNotification } from '../lib/realtime';

export interface NotificationJobPayload {
  userId?: string;
  email?: string;
  title: string;
  message: string;
  category: string;
  link?: string;
}

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

async function deliverNotification(payload: NotificationJobPayload) {
  if (payload.userId) {
    const record = await prisma.notification.create({
      data: {
        userId: payload.userId,
        title: payload.title,
        message: payload.message,
        category: payload.category,
        link: payload.link ?? null,
      },
    });
    emitUserNotification(payload.userId, record);
  }

  if (payload.email) {
    if (resend) {
      if (!process.env.EMAIL_FROM) {
        console.error('[EMAIL-CONFIG-ERROR] EMAIL_FROM environment variable is required when RESEND_API_KEY is set');
        return;
      }
      try {
        const result = await resend.emails.send({
          from: process.env.EMAIL_FROM,
          to: payload.email,
          subject: payload.title,
          text: payload.message,
        });
        if ((result as any)?.error) {
          console.error('[EMAIL-RESEND-ERROR]', payload.email, (result as any).error);
        }
      } catch (err) {
        console.error('[EMAIL-SEND-FAILED]', payload.email, err);
      }
    } else {
      console.log(`[EMAIL-DEV] To=${payload.email} Subject="${payload.title}" Body="${payload.message}"`);
    }
  }
}

let notificationQueue: Queue | null = null;
let workerStarted = false;

export function initNotificationQueue() {
  if (!process.env.REDIS_URL || process.env.ENABLE_BULLMQ !== 'true') {
    return;
  }
  try {
    const connection = new IORedis(process.env.REDIS_URL, { maxRetriesPerRequest: null });
    notificationQueue = new Queue('notifications', { connection: connection as any });
    if (!workerStarted) {
      workerStarted = true;
      new Worker(
        'notifications',
        async (job) => {
          await deliverNotification(job.data as NotificationJobPayload);
        },
        { connection: connection as any }
      );
    }
  } catch (err) {
    console.warn('Redis/BullMQ unavailable; using direct async notification dispatch.', err);
    notificationQueue = null;
  }
}

async function runInBatches<T>(items: T[], batchSize: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    await Promise.allSettled(chunk.map((item) => fn(item)));
  }
}

export async function dispatchNotification(payload: NotificationJobPayload) {
  if (notificationQueue) {
    try {
      await notificationQueue.add('send', payload, { removeOnComplete: true, attempts: 3 });
      return;
    } catch {
      // Fallback to direct delivery
    }
  }
  await deliverNotification(payload);
}

export async function notifyAllSuperAdmins(title: string, message: string, category: string, link?: string) {
  const admins = await prisma.user.findMany({
    where: { role: 'SUPER_ADMIN', isActive: true, isSuspended: false },
    select: { id: true, email: true },
  });
  await Promise.all(
    admins.map((admin) =>
      dispatchNotification({
        userId: admin.id,
        email: admin.email ?? undefined,
        title,
        message,
        category,
        link,
      })
    )
  );
}

export async function notifyCollegeAdmins(
  collegeIds: string[],
  title: string,
  message: string,
  category: string,
  link?: string
) {
  const colleges = await prisma.college.findMany({
    where: { id: { in: collegeIds }, adminUserId: { not: null } },
    include: { adminUser: { select: { id: true, email: true } } },
  });
  await Promise.all(
    colleges.map((c) =>
      c.adminUser
        ? dispatchNotification({
            userId: c.adminUser.id,
            email: c.adminUser.email ?? undefined,
            title,
            message,
            category,
            link,
          })
        : Promise.resolve()
    )
  );
}

export async function notifySubscribersOfTournament(tournament: {
  id: string;
  name: string;
  level?: string;
  startDate?: Date | string;
  venueOrOnline?: string;
  game?: { name?: string } | null;
}) {
  const subscribers = await prisma.newsletterSubscriber.findMany({
    where: { isActive: true },
    select: { email: true },
  });
  if (subscribers.length === 0) return;

  const frontendBase = (process.env.FRONTEND_URL || '').split(',')[0].trim().replace(/\/$/, '');
  const tournamentUrl = `${frontendBase}/tournaments/${tournament.id}`;
  const gameName = tournament.game?.name || 'Esports';
  const startLabel = tournament.startDate
    ? new Date(tournament.startDate).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Upcoming';

  const title = `New ${gameName} Tournament: ${tournament.name}`;
  const message = [
    `A new ${gameName} tournament is now live on GodLike Warriors!`,
    '',
    `Tournament: ${tournament.name}`,
    `Stage: ${tournament.level || 'OPEN'}`,
    `Starts: ${startLabel}`,
    `Venue: ${tournament.venueOrOnline || 'TBD'}`,
    '',
    `View details & bracket: ${tournamentUrl}`,
  ].join('\n');

  await runInBatches(subscribers, 5, (sub) =>
    dispatchNotification({
      email: sub.email,
      title,
      message,
      category: 'TOURNAMENT_ANNOUNCEMENT',
      link: `/tournaments/${tournament.id}`,
    })
  );
}

/**
 * Notify a single user by userId (fetches email automatically for email + in-app + Socket.IO delivery).
 */
export async function notifyUserById(
  userId: string,
  opts: { title: string; message: string; category: string; link?: string }
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, isActive: true, isSuspended: true },
  });
  if (!user || !user.isActive) return;

  await dispatchNotification({
    userId: user.id,
    email: user.email ?? undefined,
    title: opts.title,
    message: opts.message,
    category: opts.category,
    link: opts.link,
  });
}

/**
 * Notify all active members, team leaders, and college admins for a set of teams.
 * Deduplicates recipients by userId/email so nobody gets duplicate alerts.
 */
export async function notifyTeamsParticipantsAndAdmins(
  teamIds: string[],
  opts: {
    title: string;
    message: string;
    category: string;
    link?: string;
    includeMembers?: boolean;
    includeCollegeAdmins?: boolean;
  }
) {
  const uniqueIds = Array.from(new Set(teamIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  const teams = await prisma.team.findMany({
    where: { id: { in: uniqueIds } },
    include: {
      college: {
        include: { adminUser: { select: { id: true, email: true } } },
      },
      leaderPlayer: { select: { userId: true, email: true } },
      members:
        opts.includeMembers !== false
          ? {
              where: { status: { in: ['ACTIVE', 'SUBSTITUTE', 'LOCKED'] } },
              include: { player: { select: { userId: true, email: true } } },
            }
          : false,
    },
  });

  const recipients = new Map<string, { userId?: string; email?: string }>();
  const addRecipient = (userId?: string | null, email?: string | null) => {
    if (!userId && !email) return;
    const key = userId ? `u:${userId}` : `e:${email!.toLowerCase()}`;
    if (!recipients.has(key)) {
      recipients.set(key, {
        userId: userId ?? undefined,
        email: email ?? undefined,
      });
    }
  };

  for (const team of teams) {
    if (team.leaderPlayer) {
      addRecipient(team.leaderPlayer.userId, team.leaderPlayer.email);
    }
    if (opts.includeMembers !== false && Array.isArray(team.members)) {
      for (const m of team.members as any[]) {
        if (m.player) addRecipient(m.player.userId, m.player.email);
      }
    }
    if (opts.includeCollegeAdmins !== false && team.college?.adminUser) {
      addRecipient(team.college.adminUser.id, team.college.adminUser.email);
    }
  }

  await runInBatches(Array.from(recipients.values()), 5, (r) =>
    dispatchNotification({
      userId: r.userId,
      email: r.email,
      title: opts.title,
      message: opts.message,
      category: opts.category,
      link: opts.link,
    })
  );
}

/**
 * Broadcast an announcement to the target audience (ALL, COLLEGE_ADMINS, or COLLEGE_PLAYERS).
 */
export async function notifyAnnouncementAudience(opts: {
  audience: string;
  collegeId?: string | null;
  title: string;
  message: string;
  link?: string;
}) {
  if (opts.audience === 'COLLEGE_PLAYERS' && opts.collegeId) {
    const players = await prisma.player.findMany({
      where: { collegeId: opts.collegeId, isSuspended: false },
      select: { userId: true, email: true },
    });
    const seen = new Set<string>();
    await Promise.allSettled(
      players.map((p) => {
        const key = p.userId || p.email;
        if (!key || seen.has(key)) return Promise.resolve();
        seen.add(key);
        return dispatchNotification({
          userId: p.userId ?? undefined,
          email: p.email,
          title: opts.title,
          message: opts.message,
          category: 'ANNOUNCEMENT',
          link: opts.link || '/dashboard',
        });
      })
    );
    return;
  }

  const where =
    opts.audience === 'COLLEGE_ADMINS'
      ? { role: 'COLLEGE_ADMIN' as const, isActive: true, isSuspended: false }
      : { isActive: true, isSuspended: false };

  const users = await prisma.user.findMany({
    where,
    select: { id: true, email: true },
    take: 500,
  });

  await runInBatches(users, 5, (u) =>
    dispatchNotification({
      userId: u.id,
      email: u.email ?? undefined,
      title: opts.title,
      message: opts.message,
      category: 'ANNOUNCEMENT',
      link: opts.link || '/dashboard',
    })
  );
}

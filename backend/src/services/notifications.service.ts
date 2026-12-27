import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { Resend } from 'resend';
import { prisma } from '../lib/prisma';
import { emitUserNotification } from '../lib/realtime';

export interface NotificationJobPayload {
  userId?: string;
  email?: string;
  phone?: string;
  title: string;
  message: string;
  category: string;
  link?: string;
  dltTemplateId?: string;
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

  if (payload.phone) {
    if (process.env.MSG91_AUTH_KEY) {
      // MSG91 Indian DLT SMS Flow API
      await fetch('https://control.msg91.com/api/v5/flow/', {
        method: 'POST',
        headers: {
          authkey: process.env.MSG91_AUTH_KEY,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          template_id: payload.dltTemplateId || process.env.MSG91_DLT_OTP_TEMPLATE_ID,
          sender: process.env.MSG91_SENDER_ID || 'CLGESP',
          short_url: '0',
          mobiles: payload.phone.replace('+', ''),
          var1: payload.message,
        }),
      });
    } else {
      console.log(
        `[SMS-MSG91-DLT-DEV] To=${payload.phone} Template=${payload.dltTemplateId || 'DEFAULT'} Msg="${payload.message}"`
      );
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

  await Promise.allSettled(
    subscribers.map((sub) =>
      dispatchNotification({
        email: sub.email,
        title,
        message,
        category: 'TOURNAMENT_ANNOUNCEMENT',
        link: `/tournaments/${tournament.id}`,
      })
    )
  );
}

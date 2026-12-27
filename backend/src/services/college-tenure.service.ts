import { prisma } from '../lib/prisma';
import { cacheDelPrefix } from '../lib/cache';
import { recordAuditLog } from '../lib/audit';

/**
 * Parses "MM/YY" or "MM/YYYY" into the last millisecond of that month (UTC).
 */
export function parseCourseEndMonth(
  input: string | null | undefined
): { normalized: string; endDate: Date } | null {
  if (!input) return null;
  const match = String(input).trim().match(/^(0[1-9]|1[0-2])\/(\d{2}|\d{4})$/);
  if (!match) return null;

  const month = Number(match[1]);
  const rawYear = match[2];
  const fullYear = rawYear.length === 2 ? 2000 + Number(rawYear) : Number(rawYear);
  const endDate = new Date(Date.UTC(fullYear, month, 0, 23, 59, 59, 999));
  const normalized = `${String(month).padStart(2, '0')}/${String(fullYear).slice(-2)}`;
  return { normalized, endDate };
}

/**
 * Removes Campus Admins whose course MM/YY has elapsed while preserving
 * all college details, teams, players, and tournament history so a new
 * admin can apply for that existing college.
 */
export async function expireElapsedCollegeAdmins(): Promise<number> {
  const now = new Date();
  const expired = await prisma.college.findMany({
    where: {
      adminUserId: { not: null },
      adminAppointedUntil: { lte: now },
    },
    select: {
      id: true,
      name: true,
      adminUserId: true,
      adminCourseEndMonth: true,
      adminAppointedUntil: true,
    },
  });

  if (expired.length === 0) return 0;

  let count = 0;
  for (const col of expired) {
    const expiredAdminId = col.adminUserId;
    if (!expiredAdminId) continue;

    await prisma.$transaction(async (tx) => {
      await tx.college.update({
        where: { id: col.id },
        data: {
          adminUserId: null,
          adminCourseEndMonth: null,
          adminAppointedUntil: null,
        },
      });

      await tx.user.updateMany({
        where: { id: expiredAdminId, role: 'COLLEGE_ADMIN' },
        data: {
          role: 'PLAYER',
          tokenVersion: { increment: 1 },
        },
      });
    });

    await recordAuditLog({
      actorUserId: expiredAdminId,
      actorRole: 'SYSTEM',
      action: 'COLLEGE_ADMIN_TENURE_EXPIRED',
      entityType: 'College',
      entityId: col.id,
      beforeValue: {
        adminUserId: expiredAdminId,
        adminCourseEndMonth: col.adminCourseEndMonth,
        adminAppointedUntil: col.adminAppointedUntil,
      },
      afterValue: { adminUserId: null },
      reason: `Appointed admin tenure ended (${col.adminCourseEndMonth || 'elapsed'}).`,
    });

    count += 1;
  }

  if (count > 0) {
    cacheDelPrefix('pub:').catch(() => {});
  }
  return count;
}

import type { Socket } from 'socket.io';
import * as Sentry from '@sentry/node';
import { verifyAccessToken } from '../lib/crypto';
import { prisma } from '../lib/prisma';
import { DEFAULT_ROLE_PERMISSIONS, type Permission, type RoleKey } from '../shared';

export interface SocketUserContext {
  id: string;
  role: RoleKey;
  permissions: Permission[];
  collegeId: string | null;
}

export const socketMetrics = {
  activeConnections: 0,
  totalConnections: 0,
  authFailures: 0,
  unauthorizedRoomJoins: 0,
  eventsPublished: 0,
};

/**
 * Authenticates Socket.IO handshakes using the platform's JWT system.
 * Unauthenticated clients may connect for public tournament rooms only;
 * invalid/expired tokens or suspended accounts are explicitly rejected.
 */
export async function authenticateSocket(socket: Socket, next: (err?: Error) => void) {
  const rawAuth =
    (socket.handshake.auth?.token as string | undefined) ||
    (socket.handshake.headers?.authorization as string | undefined);

  if (!rawAuth) {
    socket.data.user = null;
    return next();
  }

  const token = rawAuth.startsWith('Bearer ') ? rawAuth.slice(7) : rawAuth;
  try {
    const decoded = verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      include: { collegeAdminOf: { select: { id: true } } },
    });

    if (!user || !user.isActive || user.isSuspended) {
      socketMetrics.authFailures += 1;
      return next(new Error('Account inactive or suspended'));
    }

    const basePermissions = DEFAULT_ROLE_PERMISSIONS[user.role as RoleKey] || [];
    const customPerms = Array.isArray(user.customPermissions)
      ? (user.customPermissions as Permission[])
      : [];
    const mergedPermissions = Array.from(new Set([...basePermissions, ...customPerms]));

    socket.data.user = {
      id: user.id,
      role: user.role as RoleKey,
      permissions: mergedPermissions,
      collegeId: user.collegeAdminOf?.id ?? null,
    } satisfies SocketUserContext;

    return next();
  } catch (err) {
    socketMetrics.authFailures += 1;
    Sentry.captureMessage('Socket.IO authentication failure', 'warning');
    return next(new Error('Invalid or expired authentication token'));
  }
}

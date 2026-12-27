import type { Socket } from 'socket.io';
import { prisma } from '../lib/prisma';
import { socketMetrics, type SocketUserContext } from './socket-auth';

const JOIN_WINDOW_MS = 10_000;
const MAX_JOINS_PER_WINDOW = 30;

function allowJoinRate(socket: Socket): boolean {
  const now = Date.now();
  const state = (socket.data._joinRate as { count: number; resetAt: number } | undefined) || {
    count: 0,
    resetAt: now + JOIN_WINDOW_MS,
  };
  if (now > state.resetAt) {
    state.count = 0;
    state.resetAt = now + JOIN_WINDOW_MS;
  }
  state.count += 1;
  socket.data._joinRate = state;
  return state.count <= MAX_JOINS_PER_WINDOW;
}

export async function authorizeAndJoinRoom(
  socket: Socket,
  roomType: 'tournament' | 'match' | 'user' | 'team' | 'college' | 'admin:super' | 'admin:college',
  targetId?: string
): Promise<{ ok: boolean; room?: string; error?: string }> {
  if (!allowJoinRate(socket)) {
    return { ok: false, error: 'Room join rate limit exceeded' };
  }

  const user = (socket.data.user as SocketUserContext | null) ?? null;

  if (roomType === 'tournament') {
    if (!targetId) return { ok: false, error: 'tournamentId required' };
    const t = await prisma.tournament.findUnique({
      where: { id: targetId },
      select: { id: true, isApproved: true },
    });
    if (!t || (!t.isApproved && user?.role !== 'SUPER_ADMIN')) {
      socketMetrics.unauthorizedRoomJoins += 1;
      return { ok: false, error: 'Tournament not found or not public' };
    }
    const room = `tournament:${t.id}`;
    await socket.join(room);
    return { ok: true, room };
  }

  if (roomType === 'match') {
    if (!targetId) return { ok: false, error: 'matchId required' };
    const m = await prisma.match.findUnique({ where: { id: targetId }, select: { id: true } });
    if (!m) return { ok: false, error: 'Match not found' };
    const room = `match:${m.id}`;
    await socket.join(room);
    return { ok: true, room };
  }

  if (!user) {
    socketMetrics.unauthorizedRoomJoins += 1;
    return { ok: false, error: 'Authentication required for private rooms' };
  }

  if (roomType === 'user') {
    const uid = targetId || user.id;
    if (uid !== user.id && user.role !== 'SUPER_ADMIN') {
      socketMetrics.unauthorizedRoomJoins += 1;
      return { ok: false, error: 'Forbidden: cannot join another user room' };
    }
    const room = `user:${uid}`;
    await socket.join(room);
    return { ok: true, room };
  }

  if (roomType === 'admin:super') {
    if (user.role !== 'SUPER_ADMIN') {
      socketMetrics.unauthorizedRoomJoins += 1;
      return { ok: false, error: 'Forbidden: Super Admin only' };
    }
    await socket.join('admin:super');
    return { ok: true, room: 'admin:super' };
  }

  if (roomType === 'admin:college' || roomType === 'college') {
    if (!targetId) return { ok: false, error: 'collegeId required' };
    if (user.role !== 'SUPER_ADMIN' && user.collegeId !== targetId) {
      socketMetrics.unauthorizedRoomJoins += 1;
      return { ok: false, error: 'Forbidden: college access denied' };
    }
    const room = `${roomType}:${targetId}`;
    await socket.join(room);
    return { ok: true, room };
  }

  if (roomType === 'team') {
    if (!targetId) return { ok: false, error: 'teamId required' };
    const team = await prisma.team.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        collegeId: true,
        members: { select: { player: { select: { userId: true } } } },
      },
    });
    if (!team) return { ok: false, error: 'Team not found' };
    const isMember = team.members.some((m) => m.player?.userId === user.id);
    if (user.role !== 'SUPER_ADMIN' && user.collegeId !== team.collegeId && !isMember) {
      socketMetrics.unauthorizedRoomJoins += 1;
      return { ok: false, error: 'Forbidden: team access denied' };
    }
    const room = `team:${team.id}`;
    await socket.join(room);
    return { ok: true, room };
  }

  return { ok: false, error: 'Unsupported room type' };
}

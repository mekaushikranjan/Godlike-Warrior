import type http from 'http';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import IORedis from 'ioredis';
import { authenticateSocket, socketMetrics, type SocketUserContext } from './socket-auth';
import { authorizeAndJoinRoom } from './socket-rooms';
import { setSocketServer } from '../lib/realtime';

let pubClient: IORedis | null = null;
let subClient: IORedis | null = null;

export function initializeSocketServer(httpServer: http.Server): Server {
  const allowedOrigins = (process.env.FRONTEND_URL || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins.length > 0 ? allowedOrigins : true,
      credentials: true,
    },
  });

  if (process.env.REDIS_URL) {
    try {
      pubClient = new IORedis(process.env.REDIS_URL, {
        maxRetriesPerRequest: null,
        lazyConnect: true,
      });
      subClient = pubClient.duplicate();
      Promise.all([pubClient.connect(), subClient.connect()])
        .then(() => {
          if (pubClient && subClient) {
            io.adapter(createAdapter(pubClient, subClient));
            console.log('[gw-realtime] Socket.IO Redis adapter enabled');
          }
        })
        .catch((err) => {
          console.warn('[gw-realtime] Redis adapter skipped (single-instance mode):', err?.message || err);
        });
    } catch (err: any) {
      console.warn('[gw-realtime] Redis adapter init failed:', err?.message || err);
    }
  }

  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    socketMetrics.activeConnections += 1;
    socketMetrics.totalConnections += 1;

    const user = (socket.data.user as SocketUserContext | null) ?? null;
    if (user) {
      socket.join(`user:${user.id}`);
      if (user.role === 'SUPER_ADMIN') socket.join('admin:super');
      if (user.collegeId) socket.join(`admin:college:${user.collegeId}`);
    }

    // Backward-compatible join handlers with server-side authorization
    socket.on('join:tournament', async (tournamentId: string, cb?: (res: any) => void) => {
      const res = await authorizeAndJoinRoom(socket, 'tournament', tournamentId);
      if (cb) cb(res);
    });
    socket.on('join:match', async (matchId: string, cb?: (res: any) => void) => {
      const res = await authorizeAndJoinRoom(socket, 'match', matchId);
      if (cb) cb(res);
    });
    socket.on('join:user', async (userId: string, cb?: (res: any) => void) => {
      const res = await authorizeAndJoinRoom(socket, 'user', userId);
      if (cb) cb(res);
    });
    socket.on('join:team', async (teamId: string, cb?: (res: any) => void) => {
      const res = await authorizeAndJoinRoom(socket, 'team', teamId);
      if (cb) cb(res);
    });
    socket.on('join:college', async (collegeId: string, cb?: (res: any) => void) => {
      const res = await authorizeAndJoinRoom(socket, 'college', collegeId);
      if (cb) cb(res);
    });
    socket.on('join:admin:super', async (cb?: (res: any) => void) => {
      const res = await authorizeAndJoinRoom(socket, 'admin:super');
      if (cb) cb(res);
    });

    socket.on('disconnect', () => {
      socketMetrics.activeConnections = Math.max(0, socketMetrics.activeConnections - 1);
    });
  });

  setSocketServer(io);
  return io;
}

export async function closeSocketAdapters() {
  await Promise.all([
    pubClient?.quit().catch(() => {}),
    subClient?.quit().catch(() => {}),
  ]);
}

export function getSocketMetrics() {
  return { ...socketMetrics };
}

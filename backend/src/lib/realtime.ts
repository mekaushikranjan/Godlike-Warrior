import type { Server } from 'socket.io';

let ioInstance: Server | null = null;

export function setSocketServer(io: Server) {
  ioInstance = io;
}

export function getSocketServer(): Server | null {
  return ioInstance;
}

export function emitBracketUpdate(tournamentId: string, payload: unknown) {
  if (!ioInstance) return;
  ioInstance.to(`tournament:${tournamentId}`).emit('bracket:update', {
    tournamentId,
    payload,
    timestamp: new Date().toISOString(),
  });
}

export function emitUserNotification(userId: string, notification: unknown) {
  if (!ioInstance) return;
  ioInstance.to(`user:${userId}`).emit('notification:new', notification);
}

'use client';

import { io, type Socket } from 'socket.io-client';
import { getRuntimeConfig } from '@/lib/api';

let sharedSocket: Socket | null = null;
let connectingPromise: Promise<Socket | null> | null = null;
let socketDisabled = false;
const seenEventIds = new Set<string>();

function isUnsupportedWsHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host.endsWith('.vercel.app');
  } catch {
    return true;
  }
}

export function markEventSeen(eventId?: string): boolean {
  if (!eventId) return false;
  if (seenEventIds.has(eventId)) return true;
  seenEventIds.add(eventId);
  if (seenEventIds.size > 500) {
    const first = seenEventIds.values().next().value;
    if (first) seenEventIds.delete(first);
  }
  return false;
}

export async function getSharedSocket(): Promise<Socket | null> {
  if (socketDisabled) return null;
  if (sharedSocket && sharedSocket.connected) return sharedSocket;
  if (connectingPromise) return connectingPromise;

  connectingPromise = (async () => {
    const { wsUrl } = await getRuntimeConfig();
    if (!wsUrl || isUnsupportedWsHost(wsUrl)) {
      socketDisabled = true;
      return null;
    }

    const token =
      typeof window !== 'undefined' ? window.localStorage.getItem('gw_access_token') : null;

    if (!sharedSocket) {
      const sock = io(wsUrl, {
        transports: ['websocket', 'polling'],
        autoConnect: true,
        reconnection: true,
        reconnectionAttempts: 3,
        reconnectionDelay: 1500,
        reconnectionDelayMax: 10000,
        auth: token ? { token } : undefined,
      });

      sock.io.on('reconnect_failed', () => {
        socketDisabled = true;
        sock.close();
        if (sharedSocket === sock) sharedSocket = null;
      });

      sharedSocket = sock;
    } else if (token) {
      sharedSocket.auth = { token };
      if (!sharedSocket.connected) sharedSocket.connect();
    }

    return sharedSocket;
  })();

  try {
    return await connectingPromise;
  } finally {
    connectingPromise = null;
  }
}

export function refreshSharedSocketAuth() {
  if (socketDisabled || !sharedSocket || typeof window === 'undefined') return;
  const token = window.localStorage.getItem('gw_access_token');
  sharedSocket.auth = token ? { token } : {};
  sharedSocket.disconnect().connect();
}

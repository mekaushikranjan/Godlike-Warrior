'use client';

import { io, type Socket } from 'socket.io-client';
import { getRuntimeConfig } from '@/lib/api';

let sharedSocket: Socket | null = null;
let connectingPromise: Promise<Socket | null> | null = null;
const seenEventIds = new Set<string>();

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
  if (sharedSocket && sharedSocket.connected) return sharedSocket;
  if (connectingPromise) return connectingPromise;

  connectingPromise = (async () => {
    const { wsUrl } = await getRuntimeConfig();
    if (!wsUrl) return null;

    const token =
      typeof window !== 'undefined' ? window.localStorage.getItem('gw_access_token') : null;

    if (!sharedSocket) {
      sharedSocket = io(wsUrl, {
        transports: ['websocket', 'polling'],
        autoConnect: true,
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 10000,
        auth: token ? { token } : undefined,
      });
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
  if (!sharedSocket || typeof window === 'undefined') return;
  const token = window.localStorage.getItem('gw_access_token');
  sharedSocket.auth = token ? { token } : {};
  sharedSocket.disconnect().connect();
}

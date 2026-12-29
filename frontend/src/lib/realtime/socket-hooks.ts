'use client';

import { useEffect, useRef, useState } from 'react';
import { getSharedSocket, markEventSeen } from './socket-client';

export function useSocketStatus() {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let active = true;
    let cleanup: (() => void) | undefined;

    getSharedSocket().then((socket) => {
      if (!active || !socket) return;
      setConnected(socket.connected);
      const onConnect = () => setConnected(true);
      const onDisconnect = () => setConnected(false);
      socket.on('connect', onConnect);
      socket.on('disconnect', onDisconnect);
      cleanup = () => {
        socket.off('connect', onConnect);
        socket.off('disconnect', onDisconnect);
      };
    });

    return () => {
      active = false;
      cleanup?.();
    };
  }, []);

  return connected;
}

export function useTournamentRealtime(tournamentId: string | undefined, onUpdate: (payload?: any) => void) {
  const cbRef = useRef(onUpdate);
  cbRef.current = onUpdate;
  const connected = useSocketStatus();

  useEffect(() => {
    if (!tournamentId) return;
    let active = true;
    let cleanup: (() => void) | undefined;

    getSharedSocket().then((socket) => {
      if (!active) return;
      if (!socket) {
        // Fallback: light HTTP polling when WebSocket transport is unavailable (e.g. serverless backend)
        const timer = window.setInterval(() => {
          if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
            cbRef.current({ type: 'poll' });
          }
        }, 30000);
        cleanup = () => window.clearInterval(timer);
        return;
      }
      const join = () => socket.emit('join:tournament', tournamentId);
      if (socket.connected) join();
      socket.on('connect', join);

      const handleEvent = (data: any) => {
        if (markEventSeen(data?.eventId)) return;
        cbRef.current(data);
      };

      const events = [
        'bracket:update',
        'tournament:updated',
        'tournament:completed',
        'group:allocation_completed',
        'group:standings_updated',
        'bracket:generated',
        'bracket:team_advanced',
        'match:result_verified',
        'match:scheduled',
      ];
      for (const ev of events) socket.on(ev, handleEvent);

      cleanup = () => {
        socket.off('connect', join);
        for (const ev of events) socket.off(ev, handleEvent);
      };
    });

    return () => {
      active = false;
      cleanup?.();
    };
  }, [tournamentId]);

  return { connected };
}

export function useNotificationsRealtime(onNotification: (notif: any) => void) {
  const cbRef = useRef(onNotification);
  cbRef.current = onNotification;

  useEffect(() => {
    let active = true;
    let cleanup: (() => void) | undefined;

    getSharedSocket().then((socket) => {
      if (!active || !socket) return;
      const handler = (notif: any) => cbRef.current(notif);
      socket.on('notification:new', handler);
      cleanup = () => socket.off('notification:new', handler);
    });

    return () => {
      active = false;
      cleanup?.();
    };
  }, []);
}

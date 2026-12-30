'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useNotificationsRealtime } from '@/lib/realtime/socket-hooks';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  link?: string | null;
  readAt?: string | null;
  createdAt: string;
}

export function NotificationBell({ variant = 'sidebar' }: { variant?: 'sidebar' | 'mobile' }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    if (loading || !user) return;
    try {
      const res = await apiFetch<{ notifications: NotificationItem[]; unreadCount?: number }>(
        '/notifications'
      );
      const list = res.notifications || [];
      setItems(list);
      setUnreadCount(
        typeof res.unreadCount === 'number'
          ? res.unreadCount
          : list.filter((n) => !n.readAt).length
      );
    } catch {
      // Ignore transient fetch errors
    }
  }, [user, loading]);

  useEffect(() => {
    loadNotifications();
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        loadNotifications();
      }
    }, 30000);
    return () => window.clearInterval(timer);
  }, [loadNotifications]);

  useNotificationsRealtime((notif: NotificationItem) => {
    if (!notif?.id) return;
    setItems((prev) => {
      if (prev.some((x) => x.id === notif.id)) return prev;
      return [notif, ...prev].slice(0, 30);
    });
    if (!notif.readAt) {
      setUnreadCount((c) => c + 1);
    }
  });

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', onDocClick);
    }
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  if (!user) return null;

  const markRead = async (n: NotificationItem) => {
    if (!n.readAt) {
      setItems((prev) =>
        prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      apiFetch(`/notifications/${n.id}/read`, { method: 'POST' }).catch(() => {});
    }
    setOpen(false);
    if (n.link) {
      router.push(n.link);
    }
  };

  const markAllRead = async () => {
    if (unreadCount === 0) return;
    const now = new Date().toISOString();
    setItems((prev) => prev.map((x) => (x.readAt ? x : { ...x, readAt: now })));
    setUnreadCount(0);
    await apiFetch('/notifications/read-all', { method: 'POST' }).catch(() => {});
  };

  return (
    <div ref={containerRef} className="relative">
      {variant === 'sidebar' ? (
        <button
          onClick={() => setOpen((v) => !v)}
          className="relative flex w-full flex-col items-center justify-center gap-1.5 border-t border-neutral-200 py-3 text-[11px] font-semibold text-neutral-700 transition hover:bg-neutral-100 hover:text-neutral-950 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-900 dark:hover:text-white cursor-pointer"
          aria-label="Notifications"
          title="Notifications"
        >
          <span className="relative">
            <Bell className="h-6 w-6 stroke-[1.8]" />
            {unreadCount > 0 && (
              <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#c6a15b] px-1 text-[9px] font-black text-black">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </span>
          <span>Alerts</span>
        </button>
      ) : (
        <button
          onClick={() => setOpen((v) => !v)}
          className="relative rounded-lg p-2 text-neutral-700 dark:text-white cursor-pointer"
          aria-label="Notifications"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute right-1 top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#c6a15b] px-1 text-[8px] font-black text-black">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
      )}

      {open && (
        <div
          className={`z-50 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-950 ${
            variant === 'sidebar'
              ? 'fixed bottom-16 left-[92px]'
              : 'fixed right-3 top-14'
          }`}
        >
          <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-white">
              Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
            </span>
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#c6a15b] hover:underline cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-neutral-200 overflow-y-auto dark:divide-neutral-800">
            {items.length === 0 ? (
              <div className="p-5 text-center text-xs text-neutral-500 dark:text-neutral-400">
                No notifications yet.
              </div>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  onClick={() => markRead(n)}
                  className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition hover:bg-neutral-50 dark:hover:bg-neutral-900 cursor-pointer ${
                    !n.readAt ? 'bg-amber-500/5 dark:bg-[#c6a15b]/5' : ''
                  }`}
                >
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      !n.readAt ? 'bg-[#c6a15b]' : 'bg-transparent'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-neutral-900 dark:text-white">
                        {n.title}
                      </span>
                      {n.link && <ExternalLink className="h-3 w-3 shrink-0 text-neutral-400" />}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                      {n.message}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="border-t border-neutral-200 px-4 py-2.5 text-center dark:border-neutral-800">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-bold text-[#c6a15b] hover:underline"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

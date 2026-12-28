'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, ExternalLink, Inbox } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useNotificationsRealtime } from '@/lib/realtime/socket-hooks';
import { formatEnumLabel } from '@/lib/format';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { DashboardSkeleton } from '@/components/ui/skeleton';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  link?: string | null;
  readAt?: string | null;
  createdAt: string;
}

export default function NotificationsPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [fetching, setFetching] = useState(true);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    setFetching(true);
    try {
      const res = await apiFetch<{ notifications: NotificationItem[]; unreadCount?: number }>(
        '/notifications?limit=100'
      );
      const list = res.notifications || [];
      setItems(list);
      setUnreadCount(
        typeof res.unreadCount === 'number'
          ? res.unreadCount
          : list.filter((n) => !n.readAt).length
      );
    } catch {
      // Ignore transient errors
    } finally {
      setFetching(false);
    }
  }, [user]);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
      return;
    }
    if (user) {
      loadNotifications();
    }
  }, [loading, user, router, loadNotifications]);

  useNotificationsRealtime((notif: NotificationItem) => {
    if (!notif?.id) return;
    setItems((prev) => {
      if (prev.some((x) => x.id === notif.id)) return prev;
      return [notif, ...prev];
    });
    if (!notif.readAt) {
      setUnreadCount((c) => c + 1);
    }
  });

  if (loading || !user) {
    return <DashboardSkeleton />;
  }

  const handleNotificationClick = async (n: NotificationItem) => {
    if (!n.readAt) {
      const now = new Date().toISOString();
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, readAt: now } : x)));
      setUnreadCount((c) => Math.max(0, c - 1));
      apiFetch(`/notifications/${n.id}/read`, { method: 'POST' }).catch(() => {});
    }
    if (n.link) {
      router.push(n.link);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    const now = new Date().toISOString();
    setItems((prev) => prev.map((x) => (x.readAt ? x : { ...x, readAt: now })));
    setUnreadCount(0);
    await apiFetch('/notifications/read-all', { method: 'POST' }).catch(() => {});
  };

  const visibleItems = filter === 'unread' ? items.filter((n) => !n.readAt) : items;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#c6a15b]">
            <Bell className="h-3.5 w-3.5" />
            Inbox
          </div>
          <h1 className="mt-1 font-display text-3xl font-black uppercase tracking-tight text-neutral-950 dark:text-white">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            Real-time updates for tournaments, qualifications, teams, and account activity.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0}
          >
            <CheckCheck className="h-4 w-4" />
            Mark all read ({unreadCount})
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-neutral-200 pb-3 dark:border-neutral-800">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
            filter === 'all'
              ? 'bg-[#c6a15b] text-black'
              : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-900'
          }`}
        >
          All ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('unread')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
            filter === 'unread'
              ? 'bg-[#c6a15b] text-black'
              : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-900'
          }`}
        >
          Unread ({unreadCount})
        </button>
      </div>

      <Card className="divide-y divide-neutral-200 overflow-hidden dark:divide-neutral-800">
        {fetching ? (
          <div className="p-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
            Loading notifications...
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-12 text-center">
            <Inbox className="h-8 w-8 text-neutral-400" />
            <p className="text-sm font-semibold text-neutral-900 dark:text-white">
              {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              You&apos;re all caught up. New alerts will appear here in real time.
            </p>
          </div>
        ) : (
          visibleItems.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => handleNotificationClick(n)}
              className={`flex w-full items-start gap-3 p-4 text-left transition hover:bg-neutral-50 dark:hover:bg-neutral-900/60 cursor-pointer ${
                !n.readAt ? 'bg-amber-500/5 dark:bg-[#c6a15b]/5' : ''
              }`}
            >
              <span
                className={`mt-2 h-2 w-2 shrink-0 rounded-full ${
                  !n.readAt ? 'bg-[#c6a15b]' : 'bg-transparent'
                }`}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-neutral-950 dark:text-white">
                    {n.title}
                  </span>
                  <div className="flex items-center gap-2">
                    <Badge tone={!n.readAt ? 'gold' : 'neutral'}>
                      {formatEnumLabel(n.category)}
                    </Badge>
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {new Date(n.createdAt).toLocaleString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {n.link && <ExternalLink className="h-3.5 w-3.5 text-neutral-400" />}
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                  {n.message}
                </p>
              </div>
            </button>
          ))
        )}
      </Card>
    </div>
  );
}

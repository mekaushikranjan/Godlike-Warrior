'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Lock,
  KeyRound,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { Button, Card, Input } from '@/components/ui/primitives';
import { DashboardSkeleton, Skeleton } from '@/components/ui/skeleton';
import {
  AdminTabId,
  OverviewTab,
  SponsorsTab,
  ContentTab,
  SettingsAuditTab,
} from './tab-ops-settings';
import { CollegesTab, PlayersTeamsTab, UsersStaffTab } from './tab-colleges-players';
import { TournamentsTab, DisputesTab, GamesSeasonsTab } from './tab-tournaments-disputes';
import { WebhooksTab } from './tab-webhooks';

const TAB_ROUTES: Record<AdminTabId, string> = {
  overview: '/super-admin',
  colleges: '/super-admin/colleges',
  players: '/super-admin/players',
  tournaments: '/super-admin/tournaments',
  disputes: '/super-admin/disputes',
  games: '/super-admin/games',
  sponsors: '/super-admin/sponsors',
  content: '/super-admin/content',
  users: '/super-admin/users',
  settings: '/super-admin/settings',
  webhooks: '/super-admin/webhooks',
};

const TAB_TITLES: Record<AdminTabId, string> = {
  overview: 'Overview',
  colleges: 'Colleges & Docs',
  players: 'Players & Teams',
  tournaments: 'Tournaments',
  disputes: 'Disputes & Four-Eyes',
  games: 'Games & Seasons',
  sponsors: 'Sponsors',
  content: 'Content & Broadcasts',
  users: 'Users & Staff',
  settings: 'Settings & Audit',
  webhooks: 'Webhooks & Integrations',
};

const TAB_SUBTITLES: Record<AdminTabId, string> = {
  overview: 'Live queues, pending approvals, and platform health.',
  colleges: 'Review institutional applications, encrypted proofs, and admin assignments.',
  players: 'Verify student IDs, manage player eligibility, and lock or disband squads.',
  tournaments: 'Create tournaments, upload posters, seed brackets, and score matches.',
  disputes: 'Issue rulings on match protests and review Four-Eyes locked score edits.',
  games: 'Configure game titles, R2 logos, competitive seasons, and clash checks.',
  sponsors: 'Vet sponsor applications across tiers with conflict-of-interest safeguards.',
  content: 'Publish CMS blocks and broadcast targeted announcements.',
  users: 'Search platform accounts, assign roles, and manage Super Admin staff.',
  settings: 'Configure governance rules and inspect the immutable audit trail.',
  webhooks: 'Manage outgoing webhooks, Discord embeds, signing secrets, and delivery logs.',
};

function SuperAdminTabSkeleton({ tab }: { tab: AdminTabId }) {
  if (tab === 'overview') {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (tab === 'games' || tab === 'tournaments' || tab === 'sponsors') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap gap-3">
          <Skeleton className="h-10 w-56 rounded-xl" />
          <Skeleton className="h-10 w-36 rounded-xl" />
          <Skeleton className="h-10 w-32 rounded-xl" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-black"
            >
              <Skeleton className="h-32 w-full rounded-xl" />
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <div className="flex items-center justify-between pt-1">
                <Skeleton className="h-6 w-20 rounded-full" />
                <Skeleton className="h-8 w-24 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <Skeleton className="h-10 w-64 rounded-xl" />
        <Skeleton className="h-10 w-36 rounded-xl" />
        <Skeleton className="h-10 w-36 rounded-xl" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-black sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="space-y-2">
              <Skeleton className="h-5 w-52" />
              <Skeleton className="h-4 w-80 max-w-full" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-9 w-24 rounded-lg" />
              <Skeleton className="h-9 w-24 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SuperAdminConsole({ initialTab = 'overview' }: { initialTab?: AdminTabId }) {
  const router = useRouter();
  const { user, loading, setTokenAndRefresh } = useAuth();
  const tab = initialTab;
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [initialLoaded, setInitialLoaded] = useState(false);

  const [totpBlocked, setTotpBlocked] = useState(false);
  const [qrData, setQrData] = useState<{ secret: string; qrCodeDataUrl: string; devHint?: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');

  const [data, setData] = useState<any>({
    counts: {},
    colleges: [],
    changeRequests: [],
    players: [],
    playerDocs: [],
    teams: [],
    tournaments: [],
    games: [],
    seasons: [],
    disputes: [],
    correctionRequests: [],
    sponsors: [],
    contentItems: [],
    announcements: [],
    users: [],
    openDecisions: {},
    aboutImages: {},
    auditLogs: [],
  });

  const onNotify = useCallback((m: string | null, e: string | null = null) => {
    setMsg(m);
    setErr(e);
  }, []);

  const loadAll = useCallback(async () => {
    if (loading || !user || user.role !== 'SUPER_ADMIN') return;
    setRefreshing(true);
    try {
      // Run heavy dashboard count query first, then small batches of 3 to stay well within Worker concurrency limits
      const dashRes = await apiFetch('/super-admin/dashboard');
      const [colRes, playersRes, pDocsRes] = await Promise.all([
        apiFetch('/colleges/admin/queue'),
        apiFetch('/players'),
        apiFetch('/super-admin/player-documents'),
      ]);
      const [teamsRes, tourRes, gamesRes] = await Promise.all([
        apiFetch('/teams'),
        apiFetch('/super-admin/tournaments'),
        apiFetch('/games'),
      ]);
      const [seasonsRes, disputesRes, corrRes] = await Promise.all([
        apiFetch('/seasons'),
        apiFetch('/disputes'),
        apiFetch('/super-admin/correction-requests'),
      ]);
      const [sponsorsRes, contentRes, usersRes] = await Promise.all([
        apiFetch('/super-admin/sponsors'),
        apiFetch('/super-admin/content'),
        apiFetch('/super-admin/users'),
      ]);
      const [settingsRes, aboutImgRes, auditRes] = await Promise.all([
        apiFetch('/super-admin/settings/open-decisions'),
        apiFetch('/super-admin/settings/about-images'),
        apiFetch('/super-admin/audit-logs'),
      ]);

      setTotpBlocked(false);
      setData({
        counts: dashRes.counts || {},
        colleges: colRes.colleges || [],
        changeRequests: colRes.changeRequests || [],
        players: playersRes.players || [],
        playerDocs: pDocsRes.documents || [],
        teams: teamsRes.teams || [],
        tournaments: tourRes.tournaments || [],
        games: gamesRes.games || [],
        seasons: seasonsRes.seasons || [],
        disputes: disputesRes.disputes || [],
        correctionRequests: corrRes.requests || [],
        sponsors: sponsorsRes.sponsors || [],
        contentItems: contentRes.items || [],
        announcements: contentRes.announcements || [],
        users: usersRes.users || [],
        openDecisions: settingsRes.openDecisions || {},
        aboutImages: aboutImgRes.aboutImages || {},
        auditLogs: auditRes.logs || [],
      });
    } catch (e: any) {
      if (e?.code === 'TOTP_REQUIRED' || e?.status === 403) {
        setTotpBlocked(true);
      } else {
        setErr(e?.message || 'Failed to load Super Admin data.');
      }
    } finally {
      setRefreshing(false);
      setInitialLoaded(true);
    }
  }, [user, loading]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function setupTotp() {
    setErr(null);
    try {
      const res = await apiFetch('/auth/totp/setup', { method: 'POST' });
      setQrData(res);
    } catch (e: any) {
      setErr(e.message);
    }
  }

  async function verifyTotp(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      const res = await apiFetch<{ token: string }>('/auth/totp/verify', {
        method: 'POST',
        body: JSON.stringify({ code: totpCode.trim() }),
      });
      await setTokenAndRefresh(res.token);
      setTotpBlocked(false);
      setTotpCode('');
      setMsg('Two-factor authentication verified. Super Admin session unlocked.');
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/');
    }
  }, [loading, user, router]);

  if (loading && !user) {
    return <DashboardSkeleton />;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center text-sm text-neutral-500 dark:text-neutral-400">
        Redirecting to home...
      </div>
    );
  }

  if (user.role !== 'SUPER_ADMIN') {
    return (
      <div className="mx-auto max-w-lg px-4 py-20">
        <Card className="space-y-4 p-8 text-center">
          <Lock className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="font-display text-3xl font-black uppercase">Super Admin Only</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Your current role is <span className="font-semibold">{user.role}</span>. Platform-wide
            administration requires a <span className="font-semibold">SUPER_ADMIN</span> role.
          </p>
          <Link href="/dashboard">
            <Button variant="outline">Return to Dashboard</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="pb-20">
      {/* Stage Header Banner */}
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black text-white">
        <img
          src="/images/banners/finals-gold.jpg"
          alt="GodLike Warriors Operations"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-55" loading="lazy" decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/65 to-black/40" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />

        <div className="relative mx-auto flex max-w-7xl flex-col gap-5 px-4 py-9 sm:px-6 md:flex-row md:items-end md:justify-between">
          <div className="space-y-1.5 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#f3d383]">
              Super Admin
            </p>
            <h1 className="font-display text-3xl font-black uppercase tracking-tight sm:text-4xl">
              {TAB_TITLES[tab]}
            </h1>
            <p className="max-w-2xl text-xs text-neutral-200">{TAB_SUBTITLES[tab]}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-neutral-300">
              <span className="font-medium text-white">{user.name}</span>
              <span className="text-neutral-500">•</span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    user.totpEnabled && user.totpVerified ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                {user.totpEnabled && user.totpVerified ? '2FA Verified' : '2FA Verification Required'}
              </span>
            </div>
          </div>

          <Button
            variant="outline"
            onClick={loadAll}
            disabled={refreshing}
            className="border-neutral-700 bg-black/50 text-white backdrop-blur-xs hover:bg-neutral-900"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-6 px-4 pt-7 sm:px-6">
        {(msg || err) && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
              err
                ? 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {err ? (
                <AlertCircle className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>{err || msg}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setMsg(null);
                setErr(null);
              }}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Mandatory 2FA TOTP Gate */}
        {totpBlocked ? (
          <Card className="mx-auto max-w-xl space-y-5 p-8">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#c6a15b]/15 text-[#c6a15b]">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-black uppercase">
                  Two-Factor Verification Required
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Super Admin operations require an active TOTP-verified session.
                </p>
              </div>
            </div>

            {!qrData ? (
              <Button type="button" variant="outline" onClick={setupTotp}>
                Generate / Show Authenticator QR
              </Button>
            ) : (
              <div className="space-y-3 rounded-xl border border-neutral-200 p-4 text-xs dark:border-neutral-800">
                {qrData.qrCodeDataUrl && (
                  <img
                    src={qrData.qrCodeDataUrl}
                    alt="TOTP QR Code"
                    className="mx-auto h-40 w-40 rounded-lg bg-white p-2" loading="lazy" decoding="async"
                  />
                )}
                <div className="break-all text-center font-mono text-[11px]">
                  Secret: {qrData.secret}
                </div>
              </div>
            )}

            <form onSubmit={verifyTotp} className="flex gap-2">
              <Input
                required
                maxLength={6}
                placeholder="Enter 6-digit TOTP code"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
              />
              <Button type="submit" className="gold-gradient shrink-0 font-bold text-black">
                Unlock Super Admin
              </Button>
            </form>
          </Card>
        ) : (!initialLoaded || refreshing) && tab !== 'webhooks' ? (
          <SuperAdminTabSkeleton tab={tab} />
        ) : (
          <>
            {tab === 'overview' && (
              <OverviewTab
                counts={data.counts}
                recentLogs={data.auditLogs.slice(0, 6)}
                onSelectTab={(nextTab) => router.push(TAB_ROUTES[nextTab])}
              />
            )}
            {tab === 'colleges' && (
              <CollegesTab
                colleges={data.colleges}
                changeRequests={data.changeRequests}
                users={data.users}
                onReload={loadAll}
                onNotify={onNotify}
              />
            )}
            {tab === 'players' && (
              <PlayersTeamsTab
                players={data.players}
                playerDocs={data.playerDocs}
                teams={data.teams}
                onReload={loadAll}
                onNotify={onNotify}
              />
            )}
            {tab === 'tournaments' && (
              <TournamentsTab
                tournaments={data.tournaments}
                games={data.games}
                seasons={data.seasons}
                onReload={loadAll}
                onNotify={onNotify}
              />
            )}
            {tab === 'disputes' && (
              <DisputesTab
                disputes={data.disputes}
                correctionRequests={data.correctionRequests}
                onReload={loadAll}
                onNotify={onNotify}
              />
            )}
            {tab === 'games' && (
              <GamesSeasonsTab
                games={data.games}
                seasons={data.seasons}
                onReload={loadAll}
                onNotify={onNotify}
              />
            )}
            {tab === 'sponsors' && (
              <SponsorsTab sponsors={data.sponsors} onReload={loadAll} onNotify={onNotify} />
            )}
            {tab === 'content' && (
              <ContentTab
                items={data.contentItems}
                announcements={data.announcements}
                aboutImages={data.aboutImages}
                onReload={loadAll}
                onNotify={onNotify}
              />
            )}
            {tab === 'users' && (
              <UsersStaffTab users={data.users} onReload={loadAll} onNotify={onNotify} />
            )}
            {tab === 'settings' && (
              <SettingsAuditTab
                openDecisions={data.openDecisions}
                auditLogs={data.auditLogs}
                onReload={loadAll}
                onNotify={onNotify}
              />
            )}
            {tab === 'webhooks' && <WebhooksTab onNotify={onNotify} />}
          </>
        )}
      </div>
    </div>
  );
}

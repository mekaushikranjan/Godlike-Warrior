'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { DashboardSkeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Users,
  Trophy,
  Building2,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Bell,
  Copy,
  Check,
  Plus,
  KeyRound,
  Gamepad2,
  X,
  ImagePlus,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useNotificationsRealtime } from '@/lib/realtime/socket-hooks';
import { formatEnumLabel } from '@/lib/format';
import { Badge, Button, Card, Input, Select, statusTone } from '@/components/ui/primitives';
import { CampusAdminInterestModal } from '@/components/campus-admin-interest-modal';

type WorkspaceView = 'my-teams' | 'college-teams' | 'entries';
type TeamDrawer = 'none' | 'create' | 'join';

const LABEL_CLASS =
  'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400';

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading, showCampusAdmin, setCampusAdminInterest } = useAuth();
  const [interestModalOpen, setInterestModalOpen] = useState(false);
  const [view, setView] = useState<WorkspaceView>('my-teams');
  const [drawer, setDrawer] = useState<TeamDrawer>('none');

  const [profile, setProfile] = useState<any>(null);
  const [games, setGames] = useState<any[]>([]);
  const [collegeTeams, setCollegeTeams] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useNotificationsRealtime((notif: any) => {
    if (!notif?.id) return;
    setProfile((prev: any) => {
      if (!prev) return prev;
      const existing = prev.notifications || [];
      if (existing.some((x: any) => x.id === notif.id)) return prev;
      return { ...prev, notifications: [notif, ...existing].slice(0, 30) };
    });
  });
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [newTeamForm, setNewTeamForm] = useState({ name: '', gameId: '', description: '', logoUrl: '' });
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  const loadAll = useCallback(async () => {
    if (!user) return;
    const [meRes, gameRes, teamsRes] = await Promise.all([
      apiFetch<{ profile: any }>('/player/me'),
      apiFetch<{ games: any[] }>('/games'),
      apiFetch<{ teams: any[] }>('/player/teams/college'),
    ]);
    setProfile(meRes.profile);
    setGames(gameRes.games || []);
    setCollegeTeams(teamsRes.teams || []);

    if (gameRes.games?.[0]) {
      setNewTeamForm((t) => ({ ...t, gameId: t.gameId || gameRes.games[0].id }));
    }
  }, [user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function createTeam(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      await apiFetch('/player/teams', {
        method: 'POST',
        body: JSON.stringify(newTeamForm),
      });
      setNewTeamForm({ ...newTeamForm, name: '', description: '', logoUrl: '' });
      setDrawer('none');
      setView('my-teams');
      setMsg('Team created! Submitted for College Admin approval.');
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  async function uploadTeamLogoFile(file: File): Promise<string> {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('folder', 'teams');
    const res = await apiFetch<{ url: string }>('/media/upload', {
      method: 'POST',
      body: fd,
    });
    return res.url;
  }

  async function handleExistingTeamLogoChange(teamId: string, file: File) {
    setErr(null);
    setMsg(null);
    setUploadingLogo(true);
    try {
      const logoUrl = await uploadTeamLogoFile(file);
      await apiFetch(`/player/teams/${teamId}/logo`, {
        method: 'PATCH',
        body: JSON.stringify({ logoUrl }),
      });
      setMsg('Team logo updated.');
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setUploadingLogo(false);
    }
  }

  async function joinTeam(params: { teamId?: string; joinCode?: string }) {
    setErr(null);
    setMsg(null);
    try {
      await apiFetch('/player/teams/request-join', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      setJoinCode('');
      setDrawer('none');
      setMsg(params.joinCode ? 'Joined team via invite code!' : 'Join request sent to team leader.');
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  async function leaderAction(teamId: string, action: string, targetPlayerId: string) {
    setErr(null);
    try {
      await apiFetch(`/player/teams/${teamId}/leader-action`, {
        method: 'POST',
        body: JSON.stringify({ action, targetPlayerId }),
      });
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  function copyInviteCode(code: string) {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  }

  function profileHrefForMissing(itemText: string): string {
    const lower = itemText.toLowerCase();
    if (lower.includes('proof') || lower.includes('id') || lower.includes('aadhaar')) {
      return '/profile?tab=proofs';
    }
    if (lower.includes('game') || lower.includes('role')) {
      return '/profile?tab=games';
    }
    return '/profile?tab=personal';
  }

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/');
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return <DashboardSkeleton />;
  }

  const memberships = profile?.playerRecord?.teamMemberships || [];
  const playerGames = profile?.games || [];
  const notifications = profile?.notifications || [];
  const completionPct = profile?.completion?.percentage ?? 0;
  const missingItems: string[] = profile?.completion?.missing || [];
  const tournamentEntries = memberships.flatMap((m: any) => m.team?.entries || []);
  const managedCollege = profile?.collegeAdminOf;

  return (
    <div className="pb-20">
      {/* Compact Header Banner */}
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black text-white">
        <img
          src="/images/banners/arena-crimson.jpg"
          alt="GodLike Warriors Arena"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-75" loading="lazy" decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/40 to-black/20" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />

        <div className="relative mx-auto flex max-w-6xl flex-col gap-5 px-4 py-10 sm:px-6 md:flex-row md:items-end md:justify-between md:py-12">
          <div className="space-y-1.5 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
            <h1 className="font-display text-3xl font-black uppercase tracking-tight sm:text-4xl">
              {profile?.displayName || user.name || 'Welcome'}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-300">
              <span>{formatEnumLabel(user.role)}</span>
              <span className="text-neutral-600" aria-hidden="true">•</span>
              <span>{profile?.playerRecord?.college?.name || 'College not yet selected'}</span>
              <span className="text-neutral-600" aria-hidden="true">•</span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    profile?.playerRecord?.verifiedStudent ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                {profile?.playerRecord?.verifiedStudent ? 'Verified student' : 'Verification pending'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {showCampusAdmin || managedCollege ? (
              <Link href="/apply-campus-admin">
                <Button className="gold-gradient text-black font-bold">
                  <Building2 className="h-4 w-4" />
                  {managedCollege ? 'Campus Admin Portal' : 'Apply For Campus Admin'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => setInterestModalOpen(true)}
                className="border-neutral-700 text-neutral-200 hover:border-[#c6a15b] hover:bg-neutral-900 hover:text-white"
              >
                <Building2 className="h-4 w-4 text-[#c6a15b]" />
                Interested in Campus Admin?
              </Button>
            )}
          </div>
        </div>
      </section>

      <CampusAdminInterestModal
        open={interestModalOpen}
        onClose={() => setInterestModalOpen(false)}
        onAccept={() => {
          setCampusAdminInterest(true);
          setInterestModalOpen(false);
        }}
      />

      <div className="mx-auto max-w-6xl space-y-6 px-4 pt-7 sm:px-6">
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

        {/* Unified 4-Stat Metric Strip */}
        <Card className="grid divide-y divide-neutral-200 p-0 overflow-hidden dark:divide-neutral-800 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="flex flex-col justify-between gap-1.5 p-5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Profile Completion
            </span>
            <div className="flex items-baseline justify-between">
              <span className="font-display text-3xl font-black text-logo-gold">
                {completionPct}%
              </span>
              <Link
                href="/profile"
                className="text-xs font-semibold text-amber-700 hover:underline dark:text-[#f3d383]"
              >
                {completionPct < 100 ? 'Complete →' : 'View'}
              </Link>
            </div>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
              <div
                className="gold-gradient h-full transition-all duration-500"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col justify-between gap-1.5 p-5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Linked Games
            </span>
            <div className="flex items-baseline justify-between">
              <span className="font-display text-3xl font-black">{playerGames.length}</span>
              <Link
                href="/profile?tab=games"
                className="text-xs font-semibold text-amber-700 hover:underline dark:text-[#f3d383]"
              >
                Manage →
              </Link>
            </div>
            <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
              {playerGames.length > 0
                ? playerGames.map((g: any) => g.game?.shortCode || g.game?.name).join(' • ')
                : 'No game UIDs linked'}
            </p>
          </div>

          <div className="flex flex-col justify-between gap-1.5 p-5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Active Squads
            </span>
            <div className="flex items-baseline justify-between">
              <span className="font-display text-3xl font-black">{memberships.length}</span>
              <button
                type="button"
                onClick={() => setView('college-teams')}
                className="text-xs font-semibold text-amber-700 hover:underline dark:text-[#f3d383] cursor-pointer"
              >
                Directory →
              </button>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {collegeTeams.length} squads in your college
            </p>
          </div>

          <div className="flex flex-col justify-between gap-1.5 p-5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Tournament Entries
            </span>
            <div className="flex items-baseline justify-between">
              <span className="font-display text-3xl font-black">{tournamentEntries.length}</span>
              <Link
                href="/tournaments"
                className="text-xs font-semibold text-amber-700 hover:underline dark:text-[#f3d383]"
              >
                Events →
              </Link>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {notifications.length} notifications in inbox
            </p>
          </div>
        </Card>

        {/* Main 2-Column Workspace */}
        <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
          {/* Left Primary Workspace */}
          <Card className="space-y-5 p-6">
            {/* Segmented Navigation + Collapsible Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4 dark:border-neutral-800">
              <div className="flex flex-wrap gap-1.5 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-950">
                {[
                  { id: 'my-teams' as const, label: `My Teams (${memberships.length})` },
                  { id: 'college-teams' as const, label: `College Teams (${collegeTeams.length})` },
                  { id: 'entries' as const, label: `Entries (${tournamentEntries.length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setView(t.id)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                      view === t.id
                        ? 'gold-gradient text-black shadow-xs'
                        : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={drawer === 'join' ? 'primary' : 'outline'}
                  onClick={() => setDrawer(drawer === 'join' ? 'none' : 'join')}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Join Code
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={drawer === 'create' ? 'secondary' : 'primary'}
                  className={drawer === 'create' ? '' : 'gold-gradient text-black font-bold'}
                  onClick={() => setDrawer(drawer === 'create' ? 'none' : 'create')}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create Team
                </Button>
              </div>
            </div>

            {/* Collapsible Action Drawers */}
            {drawer === 'join' && (
              <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[#c6a15b]/40 bg-[#c6a15b]/5 p-4">
                <div className="flex-1 min-w-[200px]">
                  <label className={LABEL_CLASS}>8-Character Squad Invite Code</label>
                  <Input
                    placeholder="e.g. A1B2C3D4"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                  />
                </div>
                <Button
                  onClick={() => joinTeam({ joinCode })}
                  disabled={!joinCode.trim()}
                  className="gold-gradient text-black font-bold"
                >
                  Join Squad
                </Button>
                <Button type="button" variant="outline" onClick={() => setDrawer('none')}>
                  Cancel
                </Button>
              </div>
            )}

            {drawer === 'create' && (
              <form
                onSubmit={createTeam}
                className="space-y-3 rounded-xl border border-[#c6a15b]/40 bg-[#c6a15b]/5 p-4"
              >
                <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto_auto] sm:items-end">
                  <div>
                    <label className={LABEL_CLASS}>Team Name *</label>
                    <Input
                      required
                      placeholder="e.g. IITB Apex"
                      value={newTeamForm.name}
                      onChange={(e) => setNewTeamForm({ ...newTeamForm, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Game Title *</label>
                    <Select
                      value={newTeamForm.gameId}
                      onChange={(e) => setNewTeamForm({ ...newTeamForm, gameId: e.target.value })}
                    >
                      {games.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <Button
                    type="submit"
                    disabled={uploadingLogo}
                    className="gold-gradient text-black font-bold"
                  >
                    Submit Team
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setDrawer('none')}>
                    Cancel
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {newTeamForm.logoUrl && (
                    <img
                      src={newTeamForm.logoUrl}
                      alt="Team logo preview"
                      className="h-10 w-10 rounded-lg border border-neutral-300 bg-black object-cover dark:border-neutral-700"
                    />
                  )}
                  <label className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800 cursor-pointer">
                    <ImagePlus className="h-3.5 w-3.5 text-[#c6a15b]" />
                    <span>{uploadingLogo ? 'Uploading...' : newTeamForm.logoUrl ? 'Change Team Logo' : 'Add Team Logo (Optional)'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                      disabled={uploadingLogo}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setErr(null);
                        setUploadingLogo(true);
                        try {
                          const url = await uploadTeamLogoFile(f);
                          setNewTeamForm((prev) => ({ ...prev, logoUrl: url }));
                        } catch (ex: any) {
                          setErr(ex.message);
                        } finally {
                          setUploadingLogo(false);
                        }
                      }}
                    />
                  </label>
                  {newTeamForm.logoUrl && (
                    <button
                      type="button"
                      onClick={() => setNewTeamForm((prev) => ({ ...prev, logoUrl: '' }))}
                      className="text-xs font-semibold text-rose-500 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </form>
            )}

            {/* VIEW 1: My Teams */}
            {view === 'my-teams' && (
              <>
                {memberships.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-300 p-10 text-center dark:border-neutral-800">
                    <Users className="mx-auto mb-3 h-7 w-7 text-neutral-400" />
                    <div className="text-sm font-semibold">No Squads Joined Yet</div>
                    <p className="mx-auto mt-1 max-w-sm text-xs text-neutral-500 dark:text-neutral-400">
                      Create your own college roster using the button above, enter an invite code,
                      or request to join a team in your college directory.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {memberships.map((m: any) => {
                      const isLeader =
                        m.team?.leaderPlayerId &&
                        m.team.leaderPlayerId === profile?.playerRecord?.id;
                      const code = m.team?.joinCode || '';
                      return (
                        <div
                          key={m.id}
                          className="space-y-3.5 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-3">
                              {m.team?.logoUrl ? (
                                <img
                                  src={m.team.logoUrl}
                                  alt={m.team.name}
                                  className="h-11 w-11 shrink-0 rounded-xl border border-neutral-200 bg-black object-cover dark:border-neutral-800"
                                />
                              ) : (
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-neutral-100 font-display text-sm font-black text-[#c6a15b] dark:border-neutral-800 dark:bg-neutral-900">
                                  {(m.team?.name || 'TM').slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-display text-lg font-black uppercase">
                                    {m.team?.name}
                                  </span>
                                  <span className="text-xs font-semibold text-neutral-500">
                                    • {m.team?.game?.name}
                                  </span>
                                  {isLeader && <Badge tone="gold">Captain</Badge>}
                                </div>
                                <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400">
                                  <span>
                                    Captain:{' '}
                                    <span className="font-medium text-neutral-800 dark:text-neutral-200">
                                      {m.team?.leaderPlayer?.displayName ||
                                        m.team?.leaderPlayer?.fullName ||
                                        'Pending'}
                                    </span>
                                  </span>
                                  {code && (
                                    <button
                                      type="button"
                                      onClick={() => copyInviteCode(code)}
                                      className="inline-flex items-center gap-1 rounded bg-neutral-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-neutral-800 hover:bg-neutral-200 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
                                    >
                                      <span>Code: {code}</span>
                                      {copiedCode === code ? (
                                        <Check className="h-3 w-3 text-emerald-500" />
                                      ) : (
                                        <Copy className="h-3 w-3" />
                                      )}
                                    </button>
                                  )}
                                  {isLeader && !m.team?.rosterLocked && (
                                    <label className="inline-flex items-center gap-1 rounded border border-neutral-300 px-2 py-0.5 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800 cursor-pointer">
                                      <ImagePlus className="h-3 w-3 text-[#c6a15b]" />
                                      <span>{m.team?.logoUrl ? 'Change Logo' : 'Add Logo'}</span>
                                      <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp,image/gif"
                                        className="hidden"
                                        disabled={uploadingLogo}
                                        onChange={(e) => {
                                          const f = e.target.files?.[0];
                                          if (f && m.team?.id) {
                                            handleExistingTeamLogoChange(m.team.id, f);
                                          }
                                        }}
                                      />
                                    </label>
                                  )}
                                </div>
                              </div>
                            </div>
                            <Badge tone={statusTone(m.status)}>{formatEnumLabel(m.status)}</Badge>
                          </div>

                          <div className="divide-y divide-neutral-200 rounded-lg border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
                            {(m.team?.members || []).map((mem: any) => (
                              <div
                                key={mem.id}
                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                              >
                                <div className="flex items-center gap-2.5">
                                  <span className="font-semibold text-neutral-900 dark:text-white">
                                    {mem.player?.displayName || mem.player?.fullName}
                                  </span>
                                  <span className="text-neutral-500">
                                    {formatEnumLabel(mem.slotType)}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Badge tone={statusTone(mem.status)}>
                                    {formatEnumLabel(mem.status)}
                                  </Badge>
                                  {isLeader && mem.status === 'REQUESTED' && (
                                    <>
                                      <Button
                                        size="sm"
                                        onClick={() =>
                                          leaderAction(m.team.id, 'APPROVE_MEMBER', mem.playerId)
                                        }
                                      >
                                        Approve
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="danger"
                                        onClick={() =>
                                          leaderAction(m.team.id, 'REMOVE_MEMBER', mem.playerId)
                                        }
                                      >
                                        Decline
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* VIEW 2: College Teams */}
            {view === 'college-teams' && (
              <>
                {collegeTeams.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-300 p-10 text-center dark:border-neutral-800">
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      No teams registered in your college yet. Link your institution in{' '}
                      <Link href="/profile" className="font-semibold underline">
                        Profile
                      </Link>{' '}
                      or create a team above.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
                    {collegeTeams.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold text-neutral-900 dark:text-white">
                            {t.name}
                          </div>
                          <div className="text-neutral-500 dark:text-neutral-400">
                            {t.game?.name} • {t.members?.length ?? 0} members
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => joinTeam({ teamId: t.id })}
                        >
                          Request Join
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* VIEW 3: Tournament Entries */}
            {view === 'entries' && (
              <>
                {tournamentEntries.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-300 p-10 text-center dark:border-neutral-800">
                    <Trophy className="mx-auto mb-3 h-7 w-7 text-neutral-400" />
                    <div className="text-sm font-semibold">No Tournament Entries Yet</div>
                    <p className="mx-auto mt-1 max-w-sm text-xs text-neutral-500 dark:text-neutral-400">
                      Your College Admin submits verified squads into open tournaments. Upcoming
                      brackets appear here once entered.
                    </p>
                    <Link href="/tournaments" className="mt-4 inline-block">
                      <Button size="sm" variant="outline">
                        Explore Tournaments
                      </Button>
                    </Link>
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
                    {tournamentEntries.map((entry: any) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between px-4 py-3 text-xs"
                      >
                        <div>
                          <div className="font-bold text-neutral-900 dark:text-white">
                            {entry.tournament?.name}
                          </div>
                          <div className="text-neutral-500 dark:text-neutral-400">
                            Status: {formatEnumLabel(entry.status)}
                          </div>
                        </div>
                        <Badge tone={statusTone(entry.status)}>{formatEnumLabel(entry.status)}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </Card>

          {/* Right Quiet Rail */}
          <aside className="space-y-5">
            {/* Next Verification Steps (only shown when incomplete) */}
            {missingItems.length > 0 && (
              <Card className="space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
                    Verification Checklist
                  </span>
                  <span className="text-xs font-semibold text-neutral-500">
                    {missingItems.length} left
                  </span>
                </div>
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {missingItems.map((m) => (
                    <Link
                      key={m}
                      href={profileHrefForMissing(m)}
                      className="flex items-center justify-between py-2.5 text-xs text-neutral-700 transition hover:text-amber-700 dark:text-neutral-300 dark:hover:text-[#f3d383]"
                    >
                      <span className="truncate pr-2">{m}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#c6a15b]" />
                    </Link>
                  ))}
                </div>
              </Card>
            )}

            {/* Compact Game UIDs Summary */}
            <Card className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                  <Gamepad2 className="h-3.5 w-3.5 text-[#c6a15b]" />
                  Game Profiles
                </span>
                <Link
                  href="/profile?tab=games"
                  className="text-xs font-semibold text-amber-700 hover:underline dark:text-[#f3d383]"
                >
                  Edit
                </Link>
              </div>
              {playerGames.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  No game IDs added yet.
                </p>
              ) : (
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {playerGames.map((gp: any) => (
                    <div
                      key={gp.id}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {gp.game?.logoUrl && (
                          <img
                            src={gp.game.logoUrl}
                            alt={gp.game.name}
                            className="h-7 w-7 shrink-0 rounded-md border border-neutral-200 bg-neutral-950 p-0.5 object-contain dark:border-neutral-800" loading="lazy" decoding="async"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-neutral-900 dark:text-white">
                            {gp.game?.shortCode || gp.game?.name} • {gp.inGameName}
                          </div>
                          <div className="truncate font-mono text-[11px] text-neutral-500">
                            {gp.inGameId}
                          </div>
                        </div>
                      </div>
                      <Badge tone={statusTone(gp.verificationStatus)}>
                        {formatEnumLabel(gp.verificationStatus)}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Compact Notifications */}
            <Card className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                  <Bell className="h-3.5 w-3.5 text-[#c6a15b]" />
                  Recent Alerts
                </span>
                <div className="flex items-center gap-2">
                  {notifications.some((n: any) => !n.readAt) && (
                    <button
                      type="button"
                      onClick={async () => {
                        const now = new Date().toISOString();
                        setProfile((prev: any) =>
                          prev
                            ? {
                                ...prev,
                                notifications: (prev.notifications || []).map((x: any) =>
                                  x.readAt ? x : { ...x, readAt: now }
                                ),
                              }
                            : prev
                        );
                        await apiFetch('/notifications/read-all', { method: 'POST' }).catch(() => {});
                      }}
                      className="text-[11px] font-semibold text-[#c6a15b] hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                  <Link
                    href="/notifications"
                    className="text-[11px] font-semibold text-neutral-500 hover:text-[#c6a15b] dark:text-neutral-400"
                  >
                    View all
                  </Link>
                  <span className="text-xs text-neutral-500">{notifications.length}</span>
                </div>
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  You’re all caught up.
                </p>
              ) : (
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-64 overflow-y-auto">
                  {notifications.slice(0, 6).map((n: any) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        if (!n.readAt) {
                          setProfile((prev: any) =>
                            prev
                              ? {
                                  ...prev,
                                  notifications: (prev.notifications || []).map((x: any) =>
                                    x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x
                                  ),
                                }
                              : prev
                          );
                          apiFetch(`/notifications/${n.id}/read`, { method: 'POST' }).catch(() => {});
                        }
                        if (n.link) router.push(n.link);
                      }}
                      className={`block w-full py-2.5 text-left text-xs transition hover:bg-neutral-50 dark:hover:bg-neutral-900/50 cursor-pointer ${
                        !n.readAt ? 'font-medium' : 'opacity-75'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold text-neutral-900 dark:text-white">
                        {!n.readAt && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#c6a15b]" />}
                        <span className="truncate">{n.title}</span>
                      </div>
                      <p className="mt-0.5 text-neutral-500 dark:text-neutral-400">{n.message}</p>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
}

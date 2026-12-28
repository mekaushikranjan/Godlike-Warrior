'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ExternalLink,
  GitBranch,
  Lock,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatDateRange, formatEnumLabel } from '@/lib/format';
import { Badge, Button, Card, Input, Select, statusTone } from '@/components/ui/primitives';
import { TournamentStagesPanel } from '@/components/super-admin/tournament-stages-panel';
import { DashboardSkeleton } from '@/components/ui/skeleton';

const LABEL_CLASS =
  'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400';

async function uploadMediaToR2(file: File): Promise<string> {
  const fd = new FormData();
  fd.append('folder', 'tournaments');
  fd.append('file', file);
  const res = await apiFetch<{ key: string; url: string }>('/media/upload', {
    method: 'POST',
    body: fd,
  });
  return res.url;
}

export default function SuperAdminTournamentDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, loading } = useAuth();

  const [tournament, setTournament] = useState<any>(null);
  const [form, setForm] = useState<any>(null);
  const [newHighlightUrl, setNewHighlightUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [scoreEdits, setScoreEdits] = useState<
    Record<string, { teamAScore: number; teamBScore: number; winnerTeamId: string }>
  >({});
  const [newMatch, setNewMatch] = useState({
    stageId: '',
    bracketType: 'WINNERS',
    roundNumber: 1,
    bracketSlot: '',
    teamAId: '',
    teamBId: '',
  });
  const [creatingMatch, setCreatingMatch] = useState(false);
  const [stageTeamEdits, setStageTeamEdits] = useState<Record<string, any>>({});
  const [savingStageTeamId, setSavingStageTeamId] = useState<string | null>(null);

  const loadTournament = useCallback(async () => {
    try {
      const res = await apiFetch<{ tournament: any }>(`/super-admin/tournaments/${params.id}`);
      const t = res.tournament;
      setTournament(t);
      const prizes = (t.prizes && typeof t.prizes === 'object' ? t.prizes : {}) as Record<string, any>;
      const elig = (t.eligibilityRules && typeof t.eligibilityRules === 'object'
        ? t.eligibilityRules
        : {}) as Record<string, any>;

      setForm({
        name: t.name || '',
        status: t.status || 'UPCOMING',
        level: t.level || 'NATIONAL',
        type: t.type || 'OPEN',
        format: t.format || 'SINGLE_ELIMINATION',
        matchMode: t.matchMode || 'HEAD_TO_HEAD',
        venueOrOnline: t.venueOrOnline || 'ONLINE',
        city: t.city || '',
        state: t.state || '',
        maxSlots: t.maxSlots ?? 64,
        capPerCollege: t.capPerCollege ?? 2,
        sponsorOpen: Boolean(t.sponsorOpen),
        prizePool: prizes.pool || '',
        prizeSummary: prizes.summary || '',
        champions: prizes.champions || '',
        runnersUp: prizes.runnersUp || '',
        qualifiedTeamsText: Array.isArray(prizes.qualifiedTeams)
          ? prizes.qualifiedTeams.join(', ')
          : '',
        organizer: elig.organizer || '',
        instagramPosts: Array.isArray(elig.instagramPosts) ? [...elig.instagramPosts] : [],
        rawPrizes: prizes,
        rawEligibility: elig,
      });
    } catch (e: any) {
      setErr(e.message || 'Failed to load tournament');
    }
  }, [params.id]);

  useEffect(() => {
    if (!loading && (!user || user.role !== 'SUPER_ADMIN')) {
      router.replace('/login');
      return;
    }
    if (user?.role === 'SUPER_ADMIN') {
      loadTournament();
    }
  }, [loading, user, router, loadTournament]);

  if (loading || !user || !tournament || !form) {
    return <DashboardSkeleton />;
  }

  async function saveDetails(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    setSaving(true);
    try {
      const qualifiedTeams = String(form.qualifiedTeamsText || '')
        .split(',')
        .map((s: string) => s.trim())
        .filter(Boolean);

      await apiFetch(`/tournaments/${tournament.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name,
          status: form.status,
          level: form.level,
          type: form.type,
          format: form.format,
          matchMode: form.matchMode,
          venueOrOnline: form.venueOrOnline,
          city: form.city || null,
          state: form.state || null,
          maxSlots: Number(form.maxSlots),
          capPerCollege: Number(form.capPerCollege),
          sponsorOpen: Boolean(form.sponsorOpen),
          prizes: {
            ...form.rawPrizes,
            ...(form.prizePool ? { pool: form.prizePool } : { pool: undefined }),
            ...(form.prizeSummary ? { summary: form.prizeSummary } : { summary: undefined }),
            ...(form.champions ? { champions: form.champions } : { champions: undefined }),
            ...(form.runnersUp ? { runnersUp: form.runnersUp } : { runnersUp: undefined }),
            ...(qualifiedTeams.length > 0 ? { qualifiedTeams } : { qualifiedTeams: undefined }),
          },
          eligibilityRules: {
            ...form.rawEligibility,
            ...(form.organizer ? { organizer: form.organizer } : { organizer: undefined }),
            instagramPosts: form.instagramPosts,
          },
        }),
      });
      setMsg('Tournament updated successfully.');
      await loadTournament();
    } catch (ex: any) {
      setErr(ex.message);
    } finally {
      setSaving(false);
    }
  }

  async function handlePosterReplace(file: File | undefined) {
    if (!file) return;
    setMsg(null);
    setErr(null);
    setUploadingPoster(true);
    try {
      const bannerUrl = await uploadMediaToR2(file);
      await apiFetch(`/tournaments/${tournament.id}/poster`, {
        method: 'PATCH',
        body: JSON.stringify({ bannerUrl }),
      });
      setMsg('Tournament poster updated.');
      await loadTournament();
    } catch (ex: any) {
      setErr(ex.message);
    } finally {
      setUploadingPoster(false);
    }
  }

  async function decideEntry(entryId: string, status: string) {
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/entries/${entryId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setMsg(`Entry marked ${status}.`);
      await loadTournament();
    } catch (ex: any) {
      setErr(ex.message);
    }
  }

  async function seedBracket() {
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{ matches: any[] }>(`/tournaments/${tournament.id}/seed`, {
        method: 'POST',
      });
      setMsg(`Seeded ${res.matches.length} matches.`);
      await loadTournament();
    } catch (ex: any) {
      setErr(ex.message);
    }
  }

  async function createBracketMatch(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    setCreatingMatch(true);
    try {
      await apiFetch(`/tournaments/${tournament.id}/matches`, {
        method: 'POST',
        body: JSON.stringify({
          stageId: newMatch.stageId || null,
          bracketType: newMatch.bracketType,
          roundNumber: Number(newMatch.roundNumber || 1),
          bracketSlot: newMatch.bracketSlot.trim() || undefined,
          teamAId: newMatch.teamAId || null,
          teamBId: newMatch.teamBId || null,
        }),
      });
      setNewMatch({
        stageId: newMatch.stageId,
        bracketType: 'WINNERS',
        roundNumber: Number(newMatch.roundNumber || 1),
        bracketSlot: '',
        teamAId: '',
        teamBId: '',
      });
      setMsg('Bracket match created.');
      await loadTournament();
    } catch (ex: any) {
      setErr(ex.message);
    } finally {
      setCreatingMatch(false);
    }
  }

  async function saveStageTeamPoints(st: any) {
    const edit = stageTeamEdits[st.id] || {
      rank: st.rank ?? 1,
      played: st.played ?? 0,
      wins: st.wins ?? 0,
      draws: st.draws ?? 0,
      losses: st.losses ?? 0,
      scoreFor: st.scoreFor ?? 0,
      scoreAgainst: st.scoreAgainst ?? 0,
      points: st.points ?? 0,
      status: st.status || 'ACTIVE',
    };
    setMsg(null);
    setErr(null);
    setSavingStageTeamId(st.id);
    try {
      await apiFetch(`/tournaments/${tournament.id}/stages/${st.stageId}/teams/${st.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          rank: Number(edit.rank),
          played: Number(edit.played),
          wins: Number(edit.wins),
          draws: Number(edit.draws),
          losses: Number(edit.losses),
          scoreFor: Number(edit.scoreFor),
          scoreAgainst: Number(edit.scoreAgainst),
          points: Number(edit.points),
          status: edit.status,
        }),
      });
      setMsg(`Updated points for ${st.team?.name || 'team'}.`);
      await loadTournament();
    } catch (ex: any) {
      setErr(ex.message);
    } finally {
      setSavingStageTeamId(null);
    }
  }

  async function submitMatchScore(match: any) {
    const edit = scoreEdits[match.id] || {
      teamAScore: match.teamAScore,
      teamBScore: match.teamBScore,
      winnerTeamId: match.winnerTeamId || '',
    };
    setMsg(null);
    setErr(null);
    try {
      if (match.status === 'LOCKED') {
        const reason = window.prompt('Four-Eyes Rule: Enter reason for locked score edit:');
        if (!reason) return;
        await apiFetch(`/matches/${match.id}/correction-requests`, {
          method: 'POST',
          body: JSON.stringify({
            proposedTeamAScore: Number(edit.teamAScore),
            proposedTeamBScore: Number(edit.teamBScore),
            proposedWinnerTeamId: edit.winnerTeamId || null,
            reason,
          }),
        });
        setMsg('Four-Eyes correction proposed for second Super Admin approval.');
      } else {
        await apiFetch(`/matches/${match.id}/score`, {
          method: 'POST',
          body: JSON.stringify({
            teamAScore: Number(edit.teamAScore),
            teamBScore: Number(edit.teamBScore),
            winnerTeamId: edit.winnerTeamId || undefined,
            lockImmediately: true,
          }),
        });
        setMsg('Match score recorded & locked.');
      }
      await loadTournament();
    } catch (ex: any) {
      setErr(ex.message);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/super-admin/tournaments"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-neutral-500 hover:text-[#c6a15b]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Tournaments
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-3xl font-black uppercase tracking-tight">
              {tournament.name}
            </h1>
            <Badge tone="gold">{formatEnumLabel(tournament.level)}</Badge>
            <Badge tone={statusTone(tournament.status)}>{formatEnumLabel(tournament.status)}</Badge>
          </div>
          <p className="text-xs text-neutral-500">
            {tournament.game?.name} • {formatDateRange(tournament.startDate, tournament.endDate)} •{' '}
            {tournament.entries?.length ?? 0}/{tournament.maxSlots} Slots
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/tournaments/${tournament.id}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-2 text-xs font-bold uppercase tracking-wider hover:border-[#c6a15b] dark:border-neutral-700"
          >
            Public Page <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <Button size="sm" variant="outline" onClick={seedBracket}>
            <GitBranch className="h-3.5 w-3.5" />
            Seed Round 1
          </Button>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-500">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-500">
          {err}
        </div>
      )}

      {/* Poster + Details Form */}
      <form onSubmit={saveDetails} className="space-y-6">
        <Card className="space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-4 dark:border-neutral-800">
            <div className="flex items-center gap-4">
              {tournament.bannerUrl ? (
                <img
                  src={tournament.bannerUrl}
                  alt={tournament.name}
                  className="h-20 w-36 rounded-xl border border-neutral-200 bg-black object-cover dark:border-neutral-800"
                />
              ) : (
                <div className="flex h-20 w-36 items-center justify-center rounded-xl border border-dashed border-neutral-300 text-xs text-neutral-500 dark:border-neutral-700">
                  No Poster
                </div>
              )}
              <div className="space-y-1">
                <div className="text-xs font-bold uppercase tracking-wider">Tournament Poster</div>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-semibold hover:border-[#c6a15b] dark:border-neutral-700 cursor-pointer">
                  <Upload className="h-3.5 w-3.5 text-[#c6a15b]" />
                  <span>{uploadingPoster ? 'Uploading...' : 'Upload / Replace Poster'}</span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp"
                    disabled={uploadingPoster}
                    onChange={(e) => handlePosterReplace(e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save All Changes'}
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className={LABEL_CLASS}>Tournament Name</label>
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Status</label>
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="UPCOMING">UPCOMING</option>
                <option value="REGISTRATION_OPEN">REGISTRATION_OPEN</option>
                <option value="IN_PROGRESS">IN_PROGRESS</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="CANCELLED">CANCELLED</option>
              </Select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Level</label>
              <Select value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
                <option value="CAMPUS">CAMPUS</option>
                <option value="COLLEGE">COLLEGE</option>
                <option value="CITY">CITY</option>
                <option value="STATE">STATE</option>
                <option value="NATIONAL">NATIONAL</option>
              </Select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Type</label>
              <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="OPEN">OPEN (Open for All)</option>
                <option value="PIPELINE">PIPELINE (College Circuit)</option>
              </Select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Match Mode</label>
              <Select
                value={form.matchMode}
                onChange={(e) => setForm({ ...form, matchMode: e.target.value })}
              >
                <option value="HEAD_TO_HEAD">Head To Head</option>
                <option value="MULTI_TEAM">Multi Team (Lobby / Battle Royale)</option>
              </Select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Format</label>
              <Select
                value={form.format}
                onChange={(e) => setForm({ ...form, format: e.target.value })}
              >
                <option value="SINGLE_ELIMINATION">Single Elimination</option>
                <option value="DOUBLE_ELIMINATION">Double Elimination</option>
                <option value="GROUP_STAGE">Group Stage</option>
                <option value="GROUP_STAGE_FINALS">Group Stage + Finals</option>
                <option value="ROUND_ROBIN">Round Robin</option>
                <option value="LOBBY_POINTS">Lobby Points</option>
              </Select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Total Slots</label>
              <Input
                type="number"
                min={2}
                value={form.maxSlots}
                onChange={(e) => setForm({ ...form, maxSlots: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Prizepool (e.g. ₹50,000)</label>
              <Input
                value={form.prizePool}
                onChange={(e) => setForm({ ...form, prizePool: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Reward / Slot Summary</label>
              <Input
                value={form.prizeSummary}
                onChange={(e) => setForm({ ...form, prizeSummary: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Hosted By / Organizer</label>
              <Input
                value={form.organizer}
                onChange={(e) => setForm({ ...form, organizer: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Champions</label>
              <Input
                value={form.champions}
                onChange={(e) => setForm({ ...form, champions: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Runners Up</label>
              <Input
                value={form.runnersUp}
                onChange={(e) => setForm({ ...form, runnersUp: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Qualified Teams (comma-separated)</label>
              <Input
                value={form.qualifiedTeamsText}
                onChange={(e) => setForm({ ...form, qualifiedTeamsText: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            <label className={LABEL_CLASS}>
              Official Highlights (Instagram Post URLs / Uploaded Images)
            </label>
            <div className="flex flex-wrap gap-2">
              <Input
                className="flex-1 min-w-[240px]"
                placeholder="https://www.instagram.com/p/..."
                value={newHighlightUrl}
                onChange={(e) => setNewHighlightUrl(e.target.value)}
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  const clean = newHighlightUrl.trim();
                  if (!clean) return;
                  setForm((prev: any) => ({
                    ...prev,
                    instagramPosts: [...prev.instagramPosts, clean],
                  }));
                  setNewHighlightUrl('');
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Add Post Link
              </Button>
              <label className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-semibold hover:border-[#c6a15b] dark:border-neutral-700 cursor-pointer">
                <Upload className="h-3.5 w-3.5 text-[#c6a15b]" />
                <span>Upload Highlight Image</span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const imageUrl = await uploadMediaToR2(f);
                      setForm((prev: any) => ({
                        ...prev,
                        instagramPosts: [
                          ...prev.instagramPosts,
                          { imageUrl, url: newHighlightUrl.trim() || undefined },
                        ],
                      }));
                      setMsg('Highlight image uploaded. Click Save All Changes to persist.');
                    } catch (ex: any) {
                      setErr(ex.message);
                    }
                  }}
                />
              </label>
            </div>

            {form.instagramPosts.length > 0 && (
              <div className="space-y-1.5 pt-2">
                {form.instagramPosts.map((item: any, idx: number) => {
                  const label =
                    typeof item === 'string'
                      ? item
                      : item?.url || item?.imageUrl || `Highlight #${idx + 1}`;
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs dark:border-neutral-800"
                    >
                      <span className="truncate font-mono text-[11px]">{label}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev: any) => ({
                            ...prev,
                            instagramPosts: prev.instagramPosts.filter((_: any, i: number) => i !== idx),
                          }))
                        }
                        className="text-rose-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      </form>

      {/* Stages & Groups Manager */}
      <TournamentStagesPanel
        tournamentId={tournament.id}
        onNotify={(m, e) => {
          setMsg(m);
          setErr(e || null);
        }}
      />

      {/* Team Points & Standings Editor */}
      {Array.isArray(tournament.groups) && tournament.groups.length > 0 && (
        <Card className="space-y-4 p-6">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
              Points Table Management
            </div>
            <h2 className="font-display text-xl font-black uppercase">
              Team Points &amp; Standings
            </h2>
          </div>

          {tournament.groups.map((grp: any) => (
            <div key={grp.id} className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#c6a15b]">
                {grp.name}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 text-[10px] font-bold uppercase text-neutral-500 dark:border-neutral-800">
                      <th className="py-2 pr-2">Rank</th>
                      <th className="py-2 pr-2">Team</th>
                      <th className="py-2 px-1">MP</th>
                      <th className="py-2 px-1">W</th>
                      <th className="py-2 px-1">D</th>
                      <th className="py-2 px-1">L</th>
                      <th className="py-2 px-1">GW/GF</th>
                      <th className="py-2 px-1">GL/GA</th>
                      <th className="py-2 px-1">Pts</th>
                      <th className="py-2 px-1">Status</th>
                      <th className="py-2 pl-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {(grp.teams || []).map((st: any) => {
                      const edit = stageTeamEdits[st.id] || {
                        rank: st.rank ?? 1,
                        played: st.played ?? 0,
                        wins: st.wins ?? 0,
                        draws: st.draws ?? 0,
                        losses: st.losses ?? 0,
                        scoreFor: st.scoreFor ?? 0,
                        scoreAgainst: st.scoreAgainst ?? 0,
                        points: st.points ?? 0,
                        status: st.status || 'ACTIVE',
                      };
                      const updateField = (field: string, val: any) =>
                        setStageTeamEdits((prev) => ({
                          ...prev,
                          [st.id]: { ...edit, [field]: val },
                        }));

                      return (
                        <tr key={st.id}>
                          <td className="py-2 pr-2">
                            <Input
                              type="number"
                              className="h-8 w-14 text-center"
                              value={edit.rank}
                              onChange={(e) => updateField('rank', e.target.value)}
                            />
                          </td>
                          <td className="py-2 pr-2 font-bold">{st.team?.name}</td>
                          <td className="py-2 px-1">
                            <Input
                              type="number"
                              className="h-8 w-14 text-center"
                              value={edit.played}
                              onChange={(e) => updateField('played', e.target.value)}
                            />
                          </td>
                          <td className="py-2 px-1">
                            <Input
                              type="number"
                              className="h-8 w-14 text-center"
                              value={edit.wins}
                              onChange={(e) => updateField('wins', e.target.value)}
                            />
                          </td>
                          <td className="py-2 px-1">
                            <Input
                              type="number"
                              className="h-8 w-14 text-center"
                              value={edit.draws}
                              onChange={(e) => updateField('draws', e.target.value)}
                            />
                          </td>
                          <td className="py-2 px-1">
                            <Input
                              type="number"
                              className="h-8 w-14 text-center"
                              value={edit.losses}
                              onChange={(e) => updateField('losses', e.target.value)}
                            />
                          </td>
                          <td className="py-2 px-1">
                            <Input
                              type="number"
                              className="h-8 w-14 text-center"
                              value={edit.scoreFor}
                              onChange={(e) => updateField('scoreFor', e.target.value)}
                            />
                          </td>
                          <td className="py-2 px-1">
                            <Input
                              type="number"
                              className="h-8 w-14 text-center"
                              value={edit.scoreAgainst}
                              onChange={(e) => updateField('scoreAgainst', e.target.value)}
                            />
                          </td>
                          <td className="py-2 px-1">
                            <Input
                              type="number"
                              className="h-8 w-16 text-center font-bold"
                              value={edit.points}
                              onChange={(e) => updateField('points', e.target.value)}
                            />
                          </td>
                          <td className="py-2 px-1">
                            <Select
                              className="h-8 w-28"
                              value={edit.status}
                              onChange={(e) => updateField('status', e.target.value)}
                            >
                              <option value="ACTIVE">ACTIVE</option>
                              <option value="QUALIFIED">QUALIFIED</option>
                              <option value="ELIMINATED">ELIMINATED</option>
                            </Select>
                          </td>
                          <td className="py-2 pl-2 text-right">
                            <Button
                              size="sm"
                              disabled={savingStageTeamId === st.id}
                              onClick={() => saveStageTeamPoints(st)}
                            >
                              {savingStageTeamId === st.id ? 'Saving...' : 'Save'}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* Team Entries */}
      <Card className="space-y-3 p-6">
        <h2 className="font-display text-xl font-black uppercase">
          Team Entries ({tournament.entries?.length ?? 0})
        </h2>
        {tournament.entries?.length === 0 ? (
          <p className="text-xs text-neutral-500">No entries yet.</p>
        ) : (
          <div className="grid gap-2 md:grid-cols-2">
            {tournament.entries.map((entry: any) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-xs dark:border-neutral-800"
              >
                <div className="min-w-0">
                  <div className="truncate font-bold">{entry.team?.name}</div>
                  <div className="truncate text-neutral-500">
                    {entry.college?.name} • {formatEnumLabel(entry.status)}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button size="sm" onClick={() => decideEntry(entry.id, 'APPROVED')}>
                    Approve
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => decideEntry(entry.id, 'REJECTED')}>
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Matches & Scoring */}
      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-black uppercase">
            Matches &amp; Scoring ({tournament.matches?.length ?? 0})
          </h2>
        </div>

        {/* Add Bracket / Stage Match */}
        <form
          onSubmit={createBracketMatch}
          className="grid gap-3 rounded-xl border border-[#c6a15b]/40 bg-[#c6a15b]/5 p-4 md:grid-cols-6 md:items-end"
        >
          <div>
            <label className={LABEL_CLASS}>Stage (Optional)</label>
            <Select
              value={newMatch.stageId}
              onChange={(e) => setNewMatch({ ...newMatch, stageId: e.target.value })}
            >
              <option value="">Main Bracket</option>
              {(tournament.stages || []).map((st: any) => (
                <option key={st.id} value={st.id}>
                  Stage {st.order}: {st.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className={LABEL_CLASS}>Round #</label>
            <Input
              type="number"
              min={1}
              value={newMatch.roundNumber}
              onChange={(e) => setNewMatch({ ...newMatch, roundNumber: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Slot Label</label>
            <Input
              placeholder="e.g. SF-1 or FINAL"
              value={newMatch.bracketSlot}
              onChange={(e) => setNewMatch({ ...newMatch, bracketSlot: e.target.value })}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Team A</label>
            <Select
              value={newMatch.teamAId}
              onChange={(e) => setNewMatch({ ...newMatch, teamAId: e.target.value })}
            >
              <option value="">TBD</option>
              {(tournament.entries || []).map((entry: any) => (
                <option key={entry.teamId} value={entry.teamId}>
                  {entry.team?.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className={LABEL_CLASS}>Team B</label>
            <Select
              value={newMatch.teamBId}
              onChange={(e) => setNewMatch({ ...newMatch, teamBId: e.target.value })}
            >
              <option value="">TBD</option>
              {(tournament.entries || []).map((entry: any) => (
                <option key={entry.teamId} value={entry.teamId}>
                  {entry.team?.name}
                </option>
              ))}
            </Select>
          </div>
          <Button type="submit" disabled={creatingMatch}>
            <Plus className="h-3.5 w-3.5" />
            {creatingMatch ? 'Adding...' : 'Add Match'}
          </Button>
        </form>
        {tournament.matches?.length === 0 ? (
          <p className="text-xs text-neutral-500">No matches scheduled yet.</p>
        ) : (
          <div className="space-y-2">
            {tournament.matches.map((m: any) => {
              const edit = scoreEdits[m.id] || {
                teamAScore: m.teamAScore,
                teamBScore: m.teamBScore,
                winnerTeamId: m.winnerTeamId || '',
              };
              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-xs dark:border-neutral-800"
                >
                  <div className="min-w-[200px]">
                    <div className="font-bold">
                      {m.bracketSlot || `R${m.roundNumber}-M${m.matchNumber}`}:{' '}
                      {m.teamA?.name || 'TBD'} vs {m.teamB?.name || 'BYE'}
                    </div>
                    <Badge tone={statusTone(m.status)}>{formatEnumLabel(m.status)}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="number"
                      className="h-8 w-16"
                      value={edit.teamAScore}
                      onChange={(e) =>
                        setScoreEdits({
                          ...scoreEdits,
                          [m.id]: { ...edit, teamAScore: Number(e.target.value) },
                        })
                      }
                    />
                    <span>–</span>
                    <Input
                      type="number"
                      className="h-8 w-16"
                      value={edit.teamBScore}
                      onChange={(e) =>
                        setScoreEdits({
                          ...scoreEdits,
                          [m.id]: { ...edit, teamBScore: Number(e.target.value) },
                        })
                      }
                    />
                    <Select
                      className="h-8 w-40"
                      value={edit.winnerTeamId}
                      onChange={(e) =>
                        setScoreEdits({
                          ...scoreEdits,
                          [m.id]: { ...edit, winnerTeamId: e.target.value },
                        })
                      }
                    >
                      <option value="">Winner</option>
                      {m.teamA && <option value={m.teamA.id}>{m.teamA.name}</option>}
                      {m.teamB && <option value={m.teamB.id}>{m.teamB.name}</option>}
                    </Select>
                    <Button
                      size="sm"
                      variant={m.status === 'LOCKED' ? 'secondary' : 'primary'}
                      onClick={() => submitMatchScore(m)}
                    >
                      {m.status === 'LOCKED' && <Lock className="h-3 w-3" />}
                      {m.status === 'LOCKED' ? 'Propose Edit' : 'Save & Lock'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

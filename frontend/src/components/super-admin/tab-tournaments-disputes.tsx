'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Calendar,
  ExternalLink,
  Gamepad2,
  GitBranch,
  Image as ImageIcon,
  Layers,
  Lock,
  Pencil,
  Plus,
  PlusCircle,
  ShieldAlert,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';

async function uploadMediaToR2(file: File, folder: 'games' | 'tournaments'): Promise<string> {
  const fd = new FormData();
  fd.append('folder', folder);
  fd.append('file', file);
  const res = await apiFetch<{ key: string; url: string }>('/media/upload', {
    method: 'POST',
    body: fd,
  });
  return res.url;
}
import { formatDateRange, formatEnumLabel } from '@/lib/format';
import { Badge, Button, Card, Input, Select, Textarea, statusTone } from '@/components/ui/primitives';
import { TournamentStagesPanel } from './tournament-stages-panel';

const LABEL_CLASS =
  'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400';

export function TournamentsTab({
  tournaments,
  games,
  seasons,
  onReload,
  onNotify,
}: {
  tournaments: any[];
  games: any[];
  seasons: any[];
  onReload: () => Promise<void>;
  onNotify: (msg: string | null, err?: string | null) => void;
}) {
  const [showCreateTournament, setShowCreateTournament] = useState(false);
  const [openStagesTournamentId, setOpenStagesTournamentId] = useState<string | null>(null);
  const [editingTournamentId, setEditingTournamentId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<any>(null);
  const [newHighlightUrl, setNewHighlightUrl] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [builderStep, setBuilderStep] = useState(1);
  const [createForm, setCreateForm] = useState({
    name: '',
    gameId: games[0]?.id || '',
    seasonId: seasons[0]?.id || '',
    level: 'CAMPUS',
    type: 'PIPELINE',
    matchMode: 'HEAD_TO_HEAD',
    format: 'SINGLE_ELIMINATION',
    venueOrOnline: 'ONLINE',
    city: '',
    state: '',
    maxSlots: 32,
    capPerCollege: 2,
    startDate: '',
    endDate: '',
    bannerUrl: '',
    sponsorOpen: true,
    numGroups: 4,
    allocationMethod: 'SNAKE',
    doubleRoundRobin: false,
    qualifyPerGroup: 2,
    winPoints: 3,
    drawPoints: 1,
    lossPoints: 0,
    tieBreakers: ['POINTS', 'HEAD_TO_HEAD', 'SCORE_DIFF', 'SCORE_FOR'],
  });
  const [uploadingPoster, setUploadingPoster] = useState(false);

  const selectedGame = games.find((g) => g.id === (createForm.gameId || games[0]?.id)) || games[0];
  const supportedFormats: string[] = Array.isArray(selectedGame?.formats) && selectedGame.formats.length > 0
    ? selectedGame.formats
    : ['SINGLE_ELIMINATION', 'DOUBLE_ELIMINATION', 'GROUP_STAGE_FINALS', 'ROUND_ROBIN'];
  const supportedMatchModes: string[] = Array.isArray(selectedGame?.matchModes) && selectedGame.matchModes.length > 0
    ? selectedGame.matchModes
    : ['HEAD_TO_HEAD'];
  const usesGroupStage = createForm.format === 'GROUP_STAGE_FINALS' || createForm.format === 'ROUND_ROBIN';

  const [scoreInputs, setScoreInputs] = useState<
    Record<string, { a: string; b: string; winnerId: string; lock: boolean }>
  >({});

  async function createTournament(e: React.FormEvent) {
    e.preventDefault();
    onNotify(null, null);
    try {
      await apiFetch('/tournaments', {
        method: 'POST',
        body: JSON.stringify({
          name: createForm.name,
          gameId: createForm.gameId || games[0]?.id,
          seasonId: createForm.seasonId || null,
          level: createForm.level,
          type: createForm.type,
          format: createForm.format,
          matchMode: createForm.matchMode,
          venueOrOnline: createForm.venueOrOnline,
          city: createForm.city,
          state: createForm.state,
          maxSlots: Number(createForm.maxSlots),
          capPerCollege: Number(createForm.capPerCollege),
          startDate: new Date(createForm.startDate).toISOString(),
          endDate: new Date(createForm.endDate).toISOString(),
          bannerUrl: createForm.bannerUrl,
          sponsorOpen: createForm.sponsorOpen,
          groupConfig: usesGroupStage
            ? {
                numGroups: Number(createForm.numGroups),
                allocationMethod: createForm.allocationMethod,
                doubleRoundRobin: Boolean(createForm.doubleRoundRobin),
                qualifyPerGroup: Number(createForm.qualifyPerGroup),
                winPoints: Number(createForm.winPoints),
                drawPoints: Number(createForm.drawPoints),
                lossPoints: Number(createForm.lossPoints),
                tieBreakers: createForm.tieBreakers,
              }
            : undefined,
        }),
      });
      setCreateForm({
        ...createForm,
        name: '',
        city: '',
        state: '',
        startDate: '',
        endDate: '',
        bannerUrl: '',
      });
      setShowCreateTournament(false);
      onNotify('Tournament created and published.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function decideEntry(entryId: string, status: string) {
    onNotify(null, null);
    try {
      await apiFetch(`/entries/${entryId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      onNotify(`Entry marked as ${formatEnumLabel(status)}.`);
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function seedBracket(tournamentId: string) {
    onNotify(null, null);
    try {
      const res = await apiFetch<{ matches: any[] }>(`/tournaments/${tournamentId}/seed`, {
        method: 'POST',
      });
      onNotify(`Seeded Round 1 bracket (${res.matches?.length ?? 0} matches created).`);
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function submitScore(match: any) {
    const val = scoreInputs[match.id] || {
      a: String(match.teamAScore ?? 0),
      b: String(match.teamBScore ?? 0),
      winnerId: match.winnerTeamId || '',
      lock: true,
    };
    onNotify(null, null);
    try {
      if (match.status === 'LOCKED') {
        const reason = window.prompt('Match is locked. Enter written reason for Four-Eyes proposal:');
        if (!reason) return;
        await apiFetch(`/matches/${match.id}/correction-requests`, {
          method: 'POST',
          body: JSON.stringify({
            proposedTeamAScore: Number(val.a),
            proposedTeamBScore: Number(val.b),
            proposedWinnerTeamId: val.winnerId || null,
            reason,
          }),
        });
        onNotify('Locked score correction proposal submitted for second Super Admin approval.');
      } else {
        await apiFetch(`/matches/${match.id}/score`, {
          method: 'POST',
          body: JSON.stringify({
            teamAScore: Number(val.a),
            teamBScore: Number(val.b),
            winnerTeamId: val.winnerId || null,
            lockImmediately: val.lock,
          }),
        });
        onNotify(val.lock ? 'Match score saved & locked.' : 'Match score saved.');
      }
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function handleNewPosterUpload(file: File | undefined) {
    if (!file) return;
    onNotify(null, null);
    setUploadingPoster(true);
    try {
      const url = await uploadMediaToR2(file, 'tournaments');
      setCreateForm((prev) => ({ ...prev, bannerUrl: url }));
      onNotify('Tournament poster uploaded to Cloudflare R2.');
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setUploadingPoster(false);
    }
  }

  async function replaceTournamentPoster(tournamentId: string, file: File | undefined) {
    if (!file) return;
    onNotify(null, null);
    try {
      const bannerUrl = await uploadMediaToR2(file, 'tournaments');
      await apiFetch(`/tournaments/${tournamentId}/poster`, {
        method: 'PATCH',
        body: JSON.stringify({ bannerUrl }),
      });
      onNotify('Tournament poster updated.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  function openEditTournament(t: any) {
    if (editingTournamentId === t.id) {
      setEditingTournamentId(null);
      setEditForm(null);
      return;
    }
    const prizes = (t.prizes && typeof t.prizes === 'object' ? t.prizes : {}) as Record<string, any>;
    const elig = (t.eligibilityRules && typeof t.eligibilityRules === 'object'
      ? t.eligibilityRules
      : {}) as Record<string, any>;
    setEditingTournamentId(t.id);
    setNewHighlightUrl('');
    setEditForm({
      name: t.name || '',
      status: t.status || 'UPCOMING',
      level: t.level || 'NATIONAL',
      type: t.type || 'OPEN',
      format: t.format || 'SINGLE_ELIMINATION',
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
  }

  async function saveTournamentEdit(tournamentId: string) {
    if (!editForm) return;
    onNotify(null, null);
    setSavingEdit(true);
    try {
      const qualifiedTeams = String(editForm.qualifiedTeamsText || '')
        .split(',')
        .map((s: string) => s.trim())
        .filter(Boolean);

      await apiFetch(`/tournaments/${tournamentId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editForm.name,
          status: editForm.status,
          level: editForm.level,
          type: editForm.type,
          format: editForm.format,
          venueOrOnline: editForm.venueOrOnline,
          city: editForm.city || null,
          state: editForm.state || null,
          maxSlots: Number(editForm.maxSlots),
          capPerCollege: Number(editForm.capPerCollege),
          sponsorOpen: Boolean(editForm.sponsorOpen),
          prizes: {
            ...editForm.rawPrizes,
            ...(editForm.prizePool ? { pool: editForm.prizePool } : { pool: undefined }),
            ...(editForm.prizeSummary ? { summary: editForm.prizeSummary } : { summary: undefined }),
            ...(editForm.champions ? { champions: editForm.champions } : { champions: undefined }),
            ...(editForm.runnersUp ? { runnersUp: editForm.runnersUp } : { runnersUp: undefined }),
            ...(qualifiedTeams.length > 0 ? { qualifiedTeams } : { qualifiedTeams: undefined }),
          },
          eligibilityRules: {
            ...editForm.rawEligibility,
            ...(editForm.organizer ? { organizer: editForm.organizer } : { organizer: undefined }),
            instagramPosts: editForm.instagramPosts,
          },
        }),
      });
      onNotify('Tournament details & highlights updated.');
      setEditingTournamentId(null);
      setEditForm(null);
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setSavingEdit(false);
    }
  }

  async function cancelTournament(id: string) {
    const reason = window.prompt('Enter written cancellation reason:');
    if (!reason) return;
    onNotify(null, null);
    try {
      await apiFetch(`/tournaments/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      onNotify('Tournament cancelled.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  const filteredTournaments =
    levelFilter === 'ALL'
      ? tournaments
      : tournaments.filter((t) => t.level === levelFilter);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-950">
          {[
            { id: 'ALL', label: `All (${tournaments.length})` },
            { id: 'CAMPUS', label: 'Campus' },
            { id: 'CITY', label: 'City' },
            { id: 'STATE', label: 'State' },
            { id: 'NATIONAL', label: 'National' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setLevelFilter(f.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                levelFilter === f.id
                  ? 'gold-gradient text-black'
                  : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <Button
          type="button"
          size="sm"
          className="gold-gradient font-bold text-black"
          onClick={() => setShowCreateTournament(!showCreateTournament)}
        >
          <Plus className="h-3.5 w-3.5" />
          {showCreateTournament ? 'Close Form' : 'Create Tournament'}
        </Button>
      </Card>

      {/* Collapsible Create Tournament */}
      {showCreateTournament && (
        <Card className="space-y-4 border-[#c6a15b]/40 p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <PlusCircle className="h-5 w-5 text-[#c6a15b]" />
              <h2 className="font-display text-2xl font-black uppercase">Create Tournament</h2>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 1, label: '1. Game & Mode' },
                { id: 2, label: '2. Format & Groups' },
                { id: 3, label: '3. Schedule & Publish' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setBuilderStep(s.id)}
                  className={`rounded-lg px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider transition ${
                    builderStep === s.id
                      ? 'gold-gradient text-black'
                      : 'border border-neutral-300 text-neutral-600 dark:border-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {selectedGame && (
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-2.5 text-xs dark:border-neutral-800 dark:bg-neutral-950">
              <span className="font-bold text-[#c6a15b]">{selectedGame.name}:</span>
              <span>{selectedGame.teamSize} Starter{selectedGame.teamSize === 1 ? '' : 's'}</span>
              <span>• Max {selectedGame.substitutesCount} Sub{selectedGame.substitutesCount === 1 ? '' : 's'}</span>
              <span>• Default: {formatEnumLabel(selectedGame.defaultFormat || 'SINGLE_ELIMINATION')}</span>
            </div>
          )}

        <form onSubmit={createTournament} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {builderStep === 1 && (
            <>
              <div className="lg:col-span-2">
                <label className={LABEL_CLASS}>Tournament Title *</label>
                <Input
                  required
                  placeholder="e.g. Mumbai City Valorant Championship"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Game *</label>
                <Select
                  value={createForm.gameId || games[0]?.id || ''}
                  onChange={(e) => {
                    const g = games.find((item) => item.id === e.target.value);
                    setCreateForm({
                      ...createForm,
                      gameId: e.target.value,
                      format: g?.defaultFormat || createForm.format,
                      matchMode: (Array.isArray(g?.matchModes) && g.matchModes[0]) || 'HEAD_TO_HEAD',
                    });
                  }}
                >
                  {games.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.teamSize}v{g.teamSize})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Match Mode *</label>
                <Select
                  value={createForm.matchMode}
                  onChange={(e) => setCreateForm({ ...createForm, matchMode: e.target.value })}
                >
                  {supportedMatchModes.map((m) => (
                    <option key={m} value={m}>
                      {formatEnumLabel(m)}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Season (Optional)</label>
                <Select
                  value={createForm.seasonId}
                  onChange={(e) => setCreateForm({ ...createForm, seasonId: e.target.value })}
                >
                  <option value="">Standalone / Unassigned</option>
                  {seasons.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Level *</label>
                <Select
                  value={createForm.level}
                  onChange={(e) => setCreateForm({ ...createForm, level: e.target.value })}
                >
                  <option value="CAMPUS">Campus</option>
                  <option value="COLLEGE">College Cluster</option>
                  <option value="CITY">City</option>
                  <option value="STATE">State</option>
                  <option value="NATIONAL">National</option>
                </Select>
              </div>
              <div className="flex items-end lg:col-span-2">
                <Button type="button" onClick={() => setBuilderStep(2)} className="gold-gradient font-bold text-black">
                  Next: Format &amp; Groups →
                </Button>
              </div>
            </>
          )}

          {builderStep === 2 && (
            <>
              <div>
                <label className={LABEL_CLASS}>Format *</label>
                <Select
                  value={createForm.format}
                  onChange={(e) => setCreateForm({ ...createForm, format: e.target.value })}
                >
                  {supportedFormats.map((f) => (
                    <option key={f} value={f}>
                      {formatEnumLabel(f)}
                    </option>
                  ))}
                  {!supportedFormats.includes('ROUND_ROBIN') && <option value="ROUND_ROBIN">Round Robin</option>}
                  {!supportedFormats.includes('GROUP_STAGE_FINALS') && <option value="GROUP_STAGE_FINALS">Group Stage + Knockout</option>}
                </Select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Max Slots / Per College</label>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    type="number"
                    min={2}
                    value={createForm.maxSlots}
                    onChange={(e) => setCreateForm({ ...createForm, maxSlots: Number(e.target.value) })}
                  />
                  <Input
                    type="number"
                    min={1}
                    value={createForm.capPerCollege}
                    onChange={(e) => setCreateForm({ ...createForm, capPerCollege: Number(e.target.value) })}
                  />
                </div>
              </div>
              {usesGroupStage && (
                <>
                  <div>
                    <label className={LABEL_CLASS}>Groups / Qualify Per Group</label>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        type="number"
                        min={1}
                        value={createForm.numGroups}
                        onChange={(e) => setCreateForm({ ...createForm, numGroups: Number(e.target.value) })}
                      />
                      <Input
                        type="number"
                        min={1}
                        value={createForm.qualifyPerGroup}
                        onChange={(e) => setCreateForm({ ...createForm, qualifyPerGroup: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Group Allocation</label>
                    <Select
                      value={createForm.allocationMethod}
                      onChange={(e) => setCreateForm({ ...createForm, allocationMethod: e.target.value })}
                    >
                      <option value="SNAKE">Snake Seeding</option>
                      <option value="SEEDED">Seeded Allocation</option>
                      <option value="RANDOM">Random Draw</option>
                      <option value="MANUAL">Manual Allocation</option>
                    </Select>
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Points (Win / Draw / Loss)</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      <Input
                        type="number"
                        value={createForm.winPoints}
                        onChange={(e) => setCreateForm({ ...createForm, winPoints: Number(e.target.value) })}
                      />
                      <Input
                        type="number"
                        value={createForm.drawPoints}
                        onChange={(e) => setCreateForm({ ...createForm, drawPoints: Number(e.target.value) })}
                      />
                      <Input
                        type="number"
                        value={createForm.lossPoints}
                        onChange={(e) => setCreateForm({ ...createForm, lossPoints: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 text-xs font-semibold">
                      <input
                        type="checkbox"
                        checked={createForm.doubleRoundRobin}
                        onChange={(e) => setCreateForm({ ...createForm, doubleRoundRobin: e.target.checked })}
                      />
                      Double Round Robin
                    </label>
                  </div>
                </>
              )}
              <div className="flex items-end gap-2 lg:col-span-2">
                <Button type="button" variant="outline" onClick={() => setBuilderStep(1)}>
                  ← Back
                </Button>
                <Button type="button" onClick={() => setBuilderStep(3)} className="gold-gradient font-bold text-black">
                  Next: Schedule &amp; Publish →
                </Button>
              </div>
            </>
          )}

          {builderStep === 3 && (
            <>
              <div>
                <label className={LABEL_CLASS}>Start Date &amp; Time *</label>
                <Input
                  required
                  type="datetime-local"
                  value={createForm.startDate}
                  onChange={(e) => setCreateForm({ ...createForm, startDate: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>End Date &amp; Time *</label>
                <Input
                  required
                  type="datetime-local"
                  value={createForm.endDate}
                  onChange={(e) => setCreateForm({ ...createForm, endDate: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Venue / Online</label>
                <Input
                  placeholder="ONLINE or Arena name"
                  value={createForm.venueOrOnline}
                  onChange={(e) => setCreateForm({ ...createForm, venueOrOnline: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>City / State</label>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    placeholder="City"
                    value={createForm.city}
                    onChange={(e) => setCreateForm({ ...createForm, city: e.target.value })}
                  />
                  <Input
                    placeholder="State"
                    value={createForm.state}
                    onChange={(e) => setCreateForm({ ...createForm, state: e.target.value })}
                  />
                </div>
              </div>
              <div className="lg:col-span-3">
                <label className={LABEL_CLASS}>Tournament Poster (Optional — Uploaded to R2)</label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex h-10 items-center gap-2 rounded-lg border border-dashed border-neutral-300 px-4 text-xs font-semibold text-neutral-700 transition hover:border-[#c6a15b] dark:border-neutral-700 dark:text-neutral-200 cursor-pointer">
                    <Upload className="h-3.5 w-3.5 text-[#c6a15b]" />
                    <span>{uploadingPoster ? 'Uploading to R2...' : 'Choose Poster Image'}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={(e) => handleNewPosterUpload(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                  {createForm.bannerUrl && (
                    <img
                      src={createForm.bannerUrl}
                      alt="Poster preview"
                      className="h-10 w-20 rounded-lg border border-neutral-200 object-cover dark:border-neutral-800" loading="lazy" decoding="async"
                    />
                  )}
                </div>
              </div>
              <div className="flex items-end gap-2">
                <Button type="button" variant="outline" onClick={() => setBuilderStep(2)}>
                  ← Back
                </Button>
                <Button type="submit" className="w-full gold-gradient font-bold text-black">
                  Launch Tournament
                </Button>
              </div>
            </>
          )}
        </form>
      </Card>
      )}

      {/* Tournaments Control List */}
      <div className="space-y-4">
        {filteredTournaments.length === 0 ? (
          <Card className="p-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
            No tournaments found for this tier.
          </Card>
        ) : (
          filteredTournaments.map((t) => (
          <Card key={t.id} className="space-y-4 p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                {t.bannerUrl ? (
                  <img
                    src={t.bannerUrl}
                    alt={t.name}
                    className="h-14 w-24 shrink-0 rounded-lg border border-neutral-200 object-cover dark:border-neutral-800" loading="lazy" decoding="async"
                  />
                ) : (
                  <div className="flex h-14 w-24 shrink-0 items-center justify-center rounded-lg border border-dashed border-neutral-300 text-neutral-400 dark:border-neutral-800">
                    <ImageIcon className="h-5 w-5" />
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {t.game?.logoUrl ? (
                      <img
                        src={t.game.logoUrl}
                        alt={t.game.name}
                        className="h-5 w-5 rounded object-cover" loading="lazy" decoding="async"
                      />
                    ) : (
                      <Trophy className="h-4 w-4 text-[#c6a15b]" />
                    )}
                    <Link
                      href={`/super-admin/tournaments/${t.id}`}
                      className="font-display text-xl font-black uppercase hover:text-[#c6a15b]"
                    >
                      {t.name}
                    </Link>
                    <Badge tone="gold">{formatEnumLabel(t.level)}</Badge>
                    <Badge tone={statusTone(t.status)}>{formatEnumLabel(t.status)}</Badge>
                  </div>
                  <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    {t.game?.name} • {formatEnumLabel(t.format)} •{' '}
                    {formatDateRange(t.startDate, t.endDate)} • {t.entries?.length ?? 0}/{t.maxSlots}{' '}
                    entries
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/super-admin/tournaments/${t.id}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#c6a15b]/50 bg-[#c6a15b]/10 px-3 text-xs font-bold text-[#c6a15b] transition hover:bg-[#c6a15b] hover:text-black"
                >
                  <span>Open Page</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
                <label className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-semibold text-neutral-700 transition hover:border-[#c6a15b] dark:border-neutral-700 dark:text-neutral-200 cursor-pointer">
                  <Upload className="h-3.5 w-3.5 text-[#c6a15b]" />
                  <span>{t.bannerUrl ? 'Replace Poster' : 'Upload Poster'}</span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp"
                    onChange={(e) => replaceTournamentPoster(t.id, e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
                <Button
                  size="sm"
                  variant={editingTournamentId === t.id ? 'primary' : 'outline'}
                  onClick={() => openEditTournament(t)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit Details
                </Button>
                <Button
                  size="sm"
                  variant={openStagesTournamentId === t.id ? 'primary' : 'outline'}
                  onClick={() =>
                    setOpenStagesTournamentId(openStagesTournamentId === t.id ? null : t.id)
                  }
                >
                  <Layers className="h-3.5 w-3.5" />
                  Manage Stages
                </Button>
                <Button size="sm" variant="outline" onClick={() => seedBracket(t.id)}>
                  <GitBranch className="h-3.5 w-3.5" />
                  Seed Round 1
                </Button>
                {t.status !== 'CANCELLED' && (
                  <Button size="sm" variant="danger" onClick={() => cancelTournament(t.id)}>
                    Cancel Event
                  </Button>
                )}
              </div>
            </div>

            {editingTournamentId === t.id && editForm && (
              <div className="space-y-4 rounded-xl border border-[#c6a15b]/40 bg-[#c6a15b]/5 p-4">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#c6a15b]">
                    Edit Tournament Details &amp; Official Highlights
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTournamentId(null);
                      setEditForm(null);
                    }}
                    className="text-xs font-semibold text-neutral-500 hover:underline cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                <div className="grid gap-3 md:grid-cols-3">
                  <div className="md:col-span-2">
                    <label className={LABEL_CLASS}>Tournament Name</label>
                    <Input
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Status</label>
                    <Select
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    >
                      <option value="UPCOMING">UPCOMING</option>
                      <option value="REGISTRATION_OPEN">REGISTRATION_OPEN</option>
                      <option value="IN_PROGRESS">IN_PROGRESS</option>
                      <option value="COMPLETED">COMPLETED</option>
                      <option value="CANCELLED">CANCELLED</option>
                    </Select>
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Level</label>
                    <Select
                      value={editForm.level}
                      onChange={(e) => setEditForm({ ...editForm, level: e.target.value })}
                    >
                      <option value="CAMPUS">CAMPUS</option>
                      <option value="COLLEGE">COLLEGE</option>
                      <option value="CITY">CITY</option>
                      <option value="STATE">STATE</option>
                      <option value="NATIONAL">NATIONAL</option>
                    </Select>
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Type</label>
                    <Select
                      value={editForm.type}
                      onChange={(e) => setEditForm({ ...editForm, type: e.target.value })}
                    >
                      <option value="OPEN">OPEN (Open for All)</option>
                      <option value="PIPELINE">PIPELINE (College Circuit)</option>
                    </Select>
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Total Slots</label>
                    <Input
                      type="number"
                      min={2}
                      value={editForm.maxSlots}
                      onChange={(e) => setEditForm({ ...editForm, maxSlots: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Prizepool (e.g. ₹50,000)</label>
                    <Input
                      value={editForm.prizePool}
                      onChange={(e) => setEditForm({ ...editForm, prizePool: e.target.value })}
                      placeholder="₹50,000"
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Reward / Slot Summary</label>
                    <Input
                      value={editForm.prizeSummary}
                      onChange={(e) => setEditForm({ ...editForm, prizeSummary: e.target.value })}
                      placeholder="Winners get 2 Indian Slots"
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Hosted By / Organizer</label>
                    <Input
                      value={editForm.organizer}
                      onChange={(e) => setEditForm({ ...editForm, organizer: e.target.value })}
                      placeholder="GodL Warriors x Scrimverse"
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Champions</label>
                    <Input
                      value={editForm.champions}
                      onChange={(e) => setEditForm({ ...editForm, champions: e.target.value })}
                      placeholder="Team Dobby"
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Runners Up</label>
                    <Input
                      value={editForm.runnersUp}
                      onChange={(e) => setEditForm({ ...editForm, runnersUp: e.target.value })}
                      placeholder="Team Bacchu"
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Qualified Teams (comma-separated)</label>
                    <Input
                      value={editForm.qualifiedTeamsText}
                      onChange={(e) =>
                        setEditForm({ ...editForm, qualifiedTeamsText: e.target.value })
                      }
                      placeholder="Imperion 7, Elite Titans"
                    />
                  </div>
                </div>

                {/* Official Highlights Manager (Instagram Posts & Images) */}
                <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                  <label className={LABEL_CLASS}>
                    Official Highlights (Instagram Post URLs / Uploaded Images)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Input
                      className="flex-1 min-w-[240px]"
                      placeholder="Paste Instagram post URL (https://www.instagram.com/p/...)"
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
                        setEditForm((prev: any) => ({
                          ...prev,
                          instagramPosts: [...prev.instagramPosts, clean],
                        }));
                        setNewHighlightUrl('');
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Post Link
                    </Button>
                    <label className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 transition hover:border-[#c6a15b] dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 cursor-pointer">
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
                            const imageUrl = await uploadMediaToR2(f, 'tournaments');
                            setEditForm((prev: any) => ({
                              ...prev,
                              instagramPosts: [
                                ...prev.instagramPosts,
                                { imageUrl, url: newHighlightUrl.trim() || undefined },
                              ],
                            }));
                            onNotify('Highlight image uploaded.');
                          } catch (ex: any) {
                            onNotify(null, ex.message);
                          }
                        }}
                      />
                    </label>
                  </div>

                  {editForm.instagramPosts.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {editForm.instagramPosts.map((item: any, idx: number) => {
                        const label =
                          typeof item === 'string'
                            ? item
                            : item?.url || item?.imageUrl || `Highlight #${idx + 1}`;
                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs dark:border-neutral-800 dark:bg-neutral-950"
                          >
                            <span className="truncate font-mono text-[11px]">{label}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setEditForm((prev: any) => ({
                                  ...prev,
                                  instagramPosts: prev.instagramPosts.filter(
                                    (_: any, i: number) => i !== idx
                                  ),
                                }))
                              }
                              className="text-rose-500 hover:text-rose-400 cursor-pointer"
                              aria-label="Remove highlight"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={Boolean(editForm.sponsorOpen)}
                      onChange={(e) =>
                        setEditForm({ ...editForm, sponsorOpen: e.target.checked })
                      }
                    />
                    Open for Sponsorship Applications
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingEdit}
                    onClick={() => saveTournamentEdit(t.id)}
                  >
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </Button>
                </div>
              </div>
            )}

            {openStagesTournamentId === t.id && (
              <TournamentStagesPanel tournamentId={t.id} onNotify={onNotify} />
            )}

            {/* Compact Footer Summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-3 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
              <div className="flex flex-wrap items-center gap-4">
                <span>
                  <strong className="text-neutral-900 dark:text-white">{t.entries?.length ?? 0}</strong>{' '}
                  / {t.maxSlots} Entries
                </span>
                <span>
                  <strong className="text-neutral-900 dark:text-white">{t.matches?.length ?? 0}</strong>{' '}
                  Matches
                </span>
                {t.prizes?.pool && (
                  <span className="font-semibold text-[#c6a15b]">Prizepool: {t.prizes.pool}</span>
                )}
                {t.prizes?.champions && (
                  <span className="font-semibold text-emerald-500">
                    Champions: {t.prizes.champions}
                  </span>
                )}
              </div>
              <Link
                href={`/super-admin/tournaments/${t.id}`}
                className="font-bold text-[#c6a15b] hover:underline"
              >
                Manage Entries, Matches &amp; Brackets →
              </Link>
            </div>
          </Card>
          ))
        )}
      </div>
    </div>
  );
}

export function DisputesTab({
  disputes,
  correctionRequests,
  onReload,
  onNotify,
}: {
  disputes: any[];
  correctionRequests: any[];
  onReload: () => Promise<void>;
  onNotify: (msg: string | null, err?: string | null) => void;
}) {
  const [rulings, setRulings] = useState<Record<string, { ruling: string; penalty: string }>>({});
  const [corrNotes, setCorrNotes] = useState<Record<string, string>>({});

  async function ruleDispute(id: string, status: 'RESOLVED' | 'DISMISSED') {
    const val = rulings[id] || { ruling: '', penalty: '' };
    if (!val.ruling.trim()) {
      onNotify(null, 'Enter a written ruling before submitting.');
      return;
    }
    onNotify(null, null);
    try {
      await apiFetch(`/disputes/${id}/rule`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          ruling: val.ruling,
          penaltyApplied: val.penalty || null,
        }),
      });
      onNotify(`Dispute marked as ${formatEnumLabel(status)}.`);
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function decideCorrection(reqId: string, approve: boolean) {
    onNotify(null, null);
    try {
      await apiFetch(`/correction-requests/${reqId}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          approve,
          decisionNote: corrNotes[reqId] || (approve ? 'Approved by second admin' : 'Rejected'),
        }),
      });
      onNotify(approve ? 'Locked score updated.' : 'Correction request rejected.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="space-y-4 p-6">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-[#c6a15b]" />
          <h2 className="font-display text-2xl font-black uppercase">
            Four-Eyes Locked Score Corrections ({correctionRequests.length})
          </h2>
        </div>

        {correctionRequests.length === 0 ? (
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            No locked score correction proposals pending.
          </p>
        ) : (
          <div className="space-y-3">
            {correctionRequests.map((req) => (
              <div
                key={req.id}
                className="space-y-3 rounded-xl border border-neutral-200 p-4 text-xs dark:border-neutral-800"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-neutral-900 dark:text-white">
                      {req.match?.tournament?.name} • {req.match?.teamA?.name || 'TBD'} vs{' '}
                      {req.match?.teamB?.name || 'TBD'}
                    </div>
                    <div className="text-neutral-500 dark:text-neutral-400">
                      Proposed Score: {req.proposedTeamAScore} : {req.proposedTeamBScore} • By{' '}
                      {req.proposedBy?.name} • Reason: {req.reason}
                    </div>
                  </div>
                  <Badge tone={statusTone(req.status)}>{formatEnumLabel(req.status)}</Badge>
                </div>
                {req.status === 'PENDING_SECOND_ADMIN' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      className="flex-1 min-w-[200px]"
                      placeholder="Second-admin decision note..."
                      value={corrNotes[req.id] ?? ''}
                      onChange={(e) => setCorrNotes({ ...corrNotes, [req.id]: e.target.value })}
                    />
                    <Button size="sm" onClick={() => decideCorrection(req.id, true)}>
                      Approve Correction
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => decideCorrection(req.id, false)}>
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-4 p-6">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-[#c6a15b]" />
          <h2 className="font-display text-2xl font-black uppercase">
            Match Disputes &amp; Rulings ({disputes.length})
          </h2>
        </div>

        {disputes.length === 0 ? (
          <p className="text-xs text-neutral-500 dark:text-neutral-400">No disputes raised.</p>
        ) : (
          <div className="space-y-3">
            {disputes.map((d) => {
              const state = rulings[d.id] || {
                ruling: d.ruling || '',
                penalty: d.penaltyApplied || '',
              };
              return (
                <div
                  key={d.id}
                  className="space-y-3 rounded-xl border border-neutral-200 p-4 text-xs dark:border-neutral-800"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-neutral-900 dark:text-white">
                        {d.match?.tournament?.name} • Raised by {d.raisedBy?.name}
                      </div>
                      <p className="mt-1 text-neutral-600 dark:text-neutral-300">{d.summary}</p>
                    </div>
                    <Badge tone={statusTone(d.status)}>{formatEnumLabel(d.status)}</Badge>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-[1fr_200px_auto_auto]">
                    <Input
                      placeholder="Written ruling..."
                      value={state.ruling}
                      onChange={(e) =>
                        setRulings({ ...rulings, [d.id]: { ...state, ruling: e.target.value } })
                      }
                    />
                    <Input
                      placeholder="Penalty (optional)"
                      value={state.penalty}
                      onChange={(e) =>
                        setRulings({ ...rulings, [d.id]: { ...state, penalty: e.target.value } })
                      }
                    />
                    <Button size="sm" onClick={() => ruleDispute(d.id, 'RESOLVED')}>
                      Resolve
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => ruleDispute(d.id, 'DISMISSED')}>
                      Dismiss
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

export function GamesSeasonsTab({
  games,
  seasons,
  onReload,
  onNotify,
}: {
  games: any[];
  seasons: any[];
  onReload: () => Promise<void>;
  onNotify: (msg: string | null, err?: string | null) => void;
}) {
  const [gameForm, setGameForm] = useState({
    name: '',
    shortCode: '',
    logoUrl: '',
    bannerUrl: '',
    teamSize: 5,
    substitutesCount: 2,
    rolesText: 'Duelist, Controller, Initiator, Sentinel, In-game leader',
    matchModes: ['HEAD_TO_HEAD'] as string[],
    defaultFormat: 'SINGLE_ELIMINATION',
    supportsGroupStage: true,
    supportsKnockout: true,
  });
  const [uploadingGameLogo, setUploadingGameLogo] = useState(false);
  const [uploadingGameBanner, setUploadingGameBanner] = useState(false);
  const [seasonForm, setSeasonForm] = useState({
    name: '',
    startDate: '',
    endDate: '',
    status: 'ACTIVE',
    copyFromSeasonId: '',
  });
  const [clashes, setClashes] = useState<Record<string, any[]>>({});

  async function createGame(e: React.FormEvent) {
    e.preventDefault();
    onNotify(null, null);
    try {
      await apiFetch('/games', {
        method: 'POST',
        body: JSON.stringify({
          name: gameForm.name,
          shortCode: gameForm.shortCode.toUpperCase(),
          logoUrl: gameForm.logoUrl || null,
          bannerUrl: gameForm.bannerUrl || null,
          teamSize: Number(gameForm.teamSize),
          substitutesCount: Number(gameForm.substitutesCount),
          matchModes: gameForm.matchModes,
          defaultFormat: gameForm.defaultFormat,
          supportsGroupStage: gameForm.supportsGroupStage,
          supportsKnockout: gameForm.supportsKnockout,
          inGameRoles: gameForm.rolesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      setGameForm({ ...gameForm, name: '', shortCode: '', logoUrl: '', bannerUrl: '' });
      onNotify('Official game title added.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function handleNewGameLogoUpload(file: File | undefined) {
    if (!file) return;
    onNotify(null, null);
    setUploadingGameLogo(true);
    try {
      const logoUrl = await uploadMediaToR2(file, 'games');
      setGameForm((prev) => ({ ...prev, logoUrl }));
      onNotify('Game logo uploaded to Cloudflare R2.');
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setUploadingGameLogo(false);
    }
  }

  async function handleNewGameBannerUpload(file: File | undefined) {
    if (!file) return;
    onNotify(null, null);
    setUploadingGameBanner(true);
    try {
      const bannerUrl = await uploadMediaToR2(file, 'games');
      setGameForm((prev) => ({ ...prev, bannerUrl }));
      onNotify('Game banner uploaded to Cloudflare R2.');
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setUploadingGameBanner(false);
    }
  }

  async function updateGameLogo(gameId: string, file: File | undefined) {
    if (!file) return;
    onNotify(null, null);
    try {
      const logoUrl = await uploadMediaToR2(file, 'games');
      await apiFetch(`/games/${gameId}`, {
        method: 'PATCH',
        body: JSON.stringify({ logoUrl }),
      });
      onNotify('Game logo updated.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function updateGameBanner(gameId: string, file: File | undefined) {
    if (!file) return;
    onNotify(null, null);
    try {
      const bannerUrl = await uploadMediaToR2(file, 'games');
      await apiFetch(`/games/${gameId}`, {
        method: 'PATCH',
        body: JSON.stringify({ bannerUrl }),
      });
      onNotify('Game banner updated.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function updateGameSpotlightImage(game: any, file: File | undefined) {
    if (!file) return;
    onNotify(null, null);
    try {
      const spotlightImageUrl = await uploadMediaToR2(file, 'games');
      await apiFetch(`/games/${game.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          scoringConfig: {
            ...(game.scoringConfig && typeof game.scoringConfig === 'object' ? game.scoringConfig : {}),
            spotlightImageUrl,
          },
        }),
      });
      onNotify('Competitive Circuit section image updated.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  const [editingGameId, setEditingGameId] = useState<string | null>(null);
  const [editGameForm, setEditGameForm] = useState<any>(null);
  const [savingGameEdit, setSavingGameEdit] = useState(false);
  const [gameSearch, setGameSearch] = useState('');

  function openEditGame(g: any) {
    if (editingGameId === g.id) {
      setEditingGameId(null);
      setEditGameForm(null);
      return;
    }
    const sc = (g.scoringConfig && typeof g.scoringConfig === 'object' ? g.scoringConfig : {}) as Record<string, any>;
    setEditingGameId(g.id);
    setEditGameForm({
      name: g.name || '',
      shortCode: g.shortCode || '',
      teamSize: g.teamSize ?? 5,
      substitutesCount: g.substitutesCount ?? 2,
      defaultFormat: g.defaultFormat || 'SINGLE_ELIMINATION',
      matchModes: Array.isArray(g.matchModes) && g.matchModes.length > 0 ? [...g.matchModes] : ['HEAD_TO_HEAD'],
      supportsGroupStage: Boolean(g.supportsGroupStage ?? true),
      supportsKnockout: Boolean(g.supportsKnockout ?? true),
      rolesText: Array.isArray(g.inGameRoles) ? g.inGameRoles.join(', ') : '',
      mapsAndModesText: Array.isArray(g.mapsAndModes) ? g.mapsAndModes.join(', ') : '',
      statFieldsText: Array.isArray(g.statFields) ? g.statFields.join(', ') : '',
      winPoints: sc.winPoints ?? 3,
      drawPoints: sc.drawPoints ?? 1,
      lossPoints: sc.lossPoints ?? 0,
      killPoints: sc.killPoints ?? 0,
      rulesMarkdown: g.rulesMarkdown || '',
      rawScoringConfig: sc,
    });
  }

  async function saveGameEdit(gameId: string) {
    if (!editGameForm) return;
    onNotify(null, null);
    setSavingGameEdit(true);
    try {
      const splitList = (txt: string) =>
        String(txt || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

      await apiFetch(`/games/${gameId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editGameForm.name,
          shortCode: String(editGameForm.shortCode || '').toUpperCase(),
          teamSize: Number(editGameForm.teamSize),
          substitutesCount: Number(editGameForm.substitutesCount),
          defaultFormat: editGameForm.defaultFormat,
          matchModes: editGameForm.matchModes,
          supportsGroupStage: Boolean(editGameForm.supportsGroupStage),
          supportsKnockout: Boolean(editGameForm.supportsKnockout),
          inGameRoles: splitList(editGameForm.rolesText),
          mapsAndModes: splitList(editGameForm.mapsAndModesText),
          statFields: splitList(editGameForm.statFieldsText),
          rulesMarkdown: editGameForm.rulesMarkdown,
          scoringConfig: {
            ...editGameForm.rawScoringConfig,
            winPoints: Number(editGameForm.winPoints),
            drawPoints: Number(editGameForm.drawPoints),
            lossPoints: Number(editGameForm.lossPoints),
            killPoints: Number(editGameForm.killPoints),
          },
        }),
      });
      onNotify(`Game "${editGameForm.name}" updated.`);
      setEditingGameId(null);
      setEditGameForm(null);
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setSavingGameEdit(false);
    }
  }

  async function createSeason(e: React.FormEvent) {
    e.preventDefault();
    onNotify(null, null);
    try {
      await apiFetch('/seasons', {
        method: 'POST',
        body: JSON.stringify({
          name: seasonForm.name,
          startDate: new Date(seasonForm.startDate).toISOString(),
          endDate: new Date(seasonForm.endDate).toISOString(),
          status: seasonForm.status,
          ...(seasonForm.copyFromSeasonId ? { copyFromSeasonId: seasonForm.copyFromSeasonId } : {}),
        }),
      });
      setSeasonForm({ name: '', startDate: '', endDate: '', status: 'ACTIVE', copyFromSeasonId: '' });
      onNotify('Season created.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function checkClashes(seasonId: string) {
    onNotify(null, null);
    try {
      const res = await apiFetch<{ warnings: any[] }>(`/seasons/${seasonId}/clashes`);
      setClashes({ ...clashes, [seasonId]: res.warnings || [] });
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-6">
          <div className="flex items-center gap-2">
            <Gamepad2 className="h-5 w-5 text-[#c6a15b]" />
            <h2 className="font-display text-xl font-black uppercase">Add Game Title</h2>
          </div>
          <form onSubmit={createGame} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS}>Game Name *</label>
                <Input
                  required
                  placeholder="e.g. VALORANT"
                  value={gameForm.name}
                  onChange={(e) => setGameForm({ ...gameForm, name: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Short Code *</label>
                <Input
                  required
                  placeholder="VAL"
                  value={gameForm.shortCode}
                  onChange={(e) => setGameForm({ ...gameForm, shortCode: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Starters Count</label>
                <Input
                  type="number"
                  min={1}
                  value={gameForm.teamSize}
                  onChange={(e) => setGameForm({ ...gameForm, teamSize: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Substitutes Count</label>
                <Input
                  type="number"
                  min={0}
                  value={gameForm.substitutesCount}
                  onChange={(e) =>
                    setGameForm({ ...gameForm, substitutesCount: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <div>
              <label className={LABEL_CLASS}>In-Game Roles (Comma-Separated)</label>
              <Input
                value={gameForm.rolesText}
                onChange={(e) => setGameForm({ ...gameForm, rolesText: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS}>Default Format</label>
                <Select
                  value={gameForm.defaultFormat}
                  onChange={(e) => setGameForm({ ...gameForm, defaultFormat: e.target.value })}
                >
                  <option value="SINGLE_ELIMINATION">Single Elimination</option>
                  <option value="DOUBLE_ELIMINATION">Double Elimination</option>
                  <option value="GROUP_STAGE_FINALS">Group Stage + Knockout</option>
                  <option value="ROUND_ROBIN">Round Robin</option>
                  <option value="LOBBY_POINTS">Multi-Team Lobby Points</option>
                </Select>
              </div>
              <div className="flex flex-col justify-end gap-1.5 text-xs font-semibold">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={gameForm.matchModes.includes('MULTI_TEAM')}
                    onChange={(e) =>
                      setGameForm({
                        ...gameForm,
                        matchModes: e.target.checked
                          ? ['HEAD_TO_HEAD', 'MULTI_TEAM']
                          : ['HEAD_TO_HEAD'],
                      })
                    }
                  />
                  Supports Multi-Team Lobbies
                </label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={gameForm.supportsGroupStage}
                      onChange={(e) => setGameForm({ ...gameForm, supportsGroupStage: e.target.checked })}
                    />
                    Groups
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={gameForm.supportsKnockout}
                      onChange={(e) => setGameForm({ ...gameForm, supportsKnockout: e.target.checked })}
                    />
                    Knockout
                  </label>
                </div>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS}>Game Logo (Optional — Uploaded to R2)</label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex h-10 items-center gap-2 rounded-lg border border-dashed border-neutral-300 px-3.5 text-xs font-semibold text-neutral-700 transition hover:border-[#c6a15b] dark:border-neutral-700 dark:text-neutral-200 cursor-pointer">
                    <Upload className="h-3.5 w-3.5 text-[#c6a15b]" />
                    <span>{uploadingGameLogo ? 'Uploading...' : 'Choose Logo Image'}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={(e) => handleNewGameLogoUpload(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                  {gameForm.logoUrl && (
                    <img
                      src={gameForm.logoUrl}
                      alt="Game logo preview"
                      className="h-10 w-10 rounded-lg border border-neutral-200 object-cover dark:border-neutral-800" loading="lazy" decoding="async"
                    />
                  )}
                </div>
              </div>
              <div>
                <label className={LABEL_CLASS}>Game Banner (Optional — Uploaded to R2)</label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex h-10 items-center gap-2 rounded-lg border border-dashed border-neutral-300 px-3.5 text-xs font-semibold text-neutral-700 transition hover:border-[#c6a15b] dark:border-neutral-700 dark:text-neutral-200 cursor-pointer">
                    <Upload className="h-3.5 w-3.5 text-[#c6a15b]" />
                    <span>{uploadingGameBanner ? 'Uploading...' : 'Choose Banner Image'}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={(e) => handleNewGameBannerUpload(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                  {gameForm.bannerUrl && (
                    <img
                      src={gameForm.bannerUrl}
                      alt="Game banner preview"
                      className="h-10 w-16 rounded-lg border border-neutral-200 object-cover dark:border-neutral-800" loading="lazy" decoding="async"
                    />
                  )}
                </div>
              </div>
            </div>
            <Button type="submit" className="gold-gradient text-black font-bold">
              Add Game
            </Button>
          </form>
        </Card>

        <Card className="space-y-4 p-6">
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-[#c6a15b]" />
            <h2 className="font-display text-xl font-black uppercase">Create / Clone Season</h2>
          </div>
          <form onSubmit={createSeason} className="space-y-3">
            <div>
              <label className={LABEL_CLASS}>Season Name *</label>
              <Input
                required
                placeholder="e.g. Season 2027-28"
                value={seasonForm.name}
                onChange={(e) => setSeasonForm({ ...seasonForm, name: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS}>Start Date *</label>
                <Input
                  required
                  type="datetime-local"
                  value={seasonForm.startDate}
                  onChange={(e) => setSeasonForm({ ...seasonForm, startDate: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>End Date *</label>
                <Input
                  required
                  type="datetime-local"
                  value={seasonForm.endDate}
                  onChange={(e) => setSeasonForm({ ...seasonForm, endDate: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS}>Status</label>
                <Select
                  value={seasonForm.status}
                  onChange={(e) => setSeasonForm({ ...seasonForm, status: e.target.value })}
                >
                  <option value="PLANNING">Planning</option>
                  <option value="ACTIVE">Active</option>
                  <option value="ARCHIVED">Archived</option>
                </Select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Clone From Previous Season</label>
                <Select
                  value={seasonForm.copyFromSeasonId}
                  onChange={(e) =>
                    setSeasonForm({ ...seasonForm, copyFromSeasonId: e.target.value })
                  }
                >
                  <option value="">Start blank</option>
                  {seasons.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <Button type="submit" className="gold-gradient text-black font-bold">
              Create Season
            </Button>
          </form>

          {seasons.length > 0 && (
            <div className="space-y-2 border-t border-neutral-200 pt-4 dark:border-neutral-800">
              {seasons.map((s) => (
                <div
                  key={s.id}
                  className="space-y-2 rounded-lg border border-neutral-200 p-3 text-xs dark:border-neutral-800"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold">{s.name}</div>
                      <div className="text-neutral-500">
                        {s.tournaments?.length ?? 0} tournaments • {formatEnumLabel(s.status)}
                      </div>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => checkClashes(s.id)}>
                      Check Clashes
                    </Button>
                  </div>
                  {clashes[s.id] && (
                    <div className="rounded bg-neutral-100 p-2 dark:bg-neutral-900">
                      {clashes[s.id].length === 0
                        ? 'Zero schedule clashes detected.'
                        : clashes[s.id].map((w: any, i: number) => (
                            <div key={i} className="text-amber-600 dark:text-[#f3d383]">
                              • {w.message || JSON.stringify(w)}
                            </div>
                          ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Full-Width Card Grid of Game Titles */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gamepad2 className="h-5 w-5 text-[#c6a15b]" />
            <h2 className="font-display text-2xl font-black uppercase">
              Game Titles ({games.length})
            </h2>
          </div>
          <Input
            className="w-full sm:w-72"
            placeholder="Search games..."
            value={gameSearch}
            onChange={(e) => setGameSearch(e.target.value)}
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {games
            .filter((g) => {
              const q = gameSearch.trim().toLowerCase();
              if (!q) return true;
              return `${g.name} ${g.slug}`.toLowerCase().includes(q);
            })
            .map((g) => {
              const isEditing = editingGameId === g.id && editGameForm;
              return (
                <Card
                  key={g.id}
                  className={`flex flex-col overflow-hidden p-0 ${
                    isEditing ? 'md:col-span-2 xl:col-span-3 border-[#c6a15b]' : ''
                  }`}
                >
                  {g.bannerUrl && !isEditing && (
                    <div className="relative h-24 w-full overflow-hidden bg-black">
                      <img
                        src={g.bannerUrl}
                        alt={g.name}
                        className="h-full w-full object-cover object-center opacity-80"
                        loading="lazy"
                        decoding="async"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    </div>
                  )}

                  <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        {g.logoUrl ? (
                          <img
                            src={g.logoUrl}
                            alt={g.name}
                            className="h-12 w-12 shrink-0 rounded-xl border border-neutral-200 bg-neutral-950 p-1 object-contain dark:border-neutral-800"
                            loading="lazy"
                            decoding="async"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-black font-display text-sm font-black text-[#f3d383]">
                            {(g.name || 'GM').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="truncate font-display text-lg font-black uppercase">
                            {g.name}
                          </h3>
                          <p className="text-xs text-neutral-500 dark:text-neutral-400">
                            {g.teamSize}v{g.teamSize}
                            {g.substitutesCount > 0 ? ` + ${g.substitutesCount} subs` : ''} •{' '}
                            {formatEnumLabel(g.defaultFormat)}
                          </p>
                        </div>
                      </div>
                      <Link
                        href={`/games/${g.slug}`}
                        target="_blank"
                        className="shrink-0 text-neutral-400 hover:text-[#c6a15b]"
                        title="View public game page"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Link>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      {Array.isArray(g.matchModes) && g.matchModes.includes('MULTI_TEAM') && (
                        <Badge tone="gold">Multi-Team Lobby</Badge>
                      )}
                      {g.supportsGroupStage && <Badge tone="neutral">Groups</Badge>}
                      {g.supportsKnockout && <Badge tone="neutral">Knockout</Badge>}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                      <label className="inline-flex items-center gap-1 rounded-md border border-neutral-300 px-2.5 py-1 text-[11px] font-semibold hover:border-[#c6a15b] dark:border-neutral-700 cursor-pointer">
                        <Upload className="h-3 w-3 text-[#c6a15b]" />
                        <span>{g.logoUrl ? 'Logo' : '+ Logo'}</span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp"
                          onChange={(e) => updateGameLogo(g.id, e.target.files?.[0])}
                          className="hidden"
                        />
                      </label>
                      <label className="inline-flex items-center gap-1 rounded-md border border-neutral-300 px-2.5 py-1 text-[11px] font-semibold hover:border-[#c6a15b] dark:border-neutral-700 cursor-pointer">
                        <Upload className="h-3 w-3 text-[#c6a15b]" />
                        <span>{g.bannerUrl ? 'Banner' : '+ Banner'}</span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp"
                          onChange={(e) => updateGameBanner(g.id, e.target.files?.[0])}
                          className="hidden"
                        />
                      </label>
                      <label className="inline-flex items-center gap-1 rounded-md border border-neutral-300 px-2.5 py-1 text-[11px] font-semibold hover:border-[#c6a15b] dark:border-neutral-700 cursor-pointer">
                        <Upload className="h-3 w-3 text-[#c6a15b]" />
                        <span>{g.scoringConfig?.spotlightImageUrl ? 'Circuit Img' : '+ Circuit Img'}</span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp"
                          onChange={(e) => updateGameSpotlightImage(g, e.target.files?.[0])}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => openEditGame(g)}
                        className={`ml-auto inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                          isEditing
                            ? 'border-[#c6a15b] bg-[#c6a15b] text-black'
                            : 'border-neutral-300 hover:border-[#c6a15b] dark:border-neutral-700'
                        }`}
                      >
                        <Pencil className="h-3 w-3" />
                        <span>{isEditing ? 'Close' : 'Edit'}</span>
                      </button>
                    </div>

                    {isEditing && (
                      <div className="space-y-3 rounded-lg border border-[#c6a15b]/40 bg-[#c6a15b]/5 p-4">
                        <div className="grid gap-3 md:grid-cols-4">
                          <div className="md:col-span-2">
                            <label className={LABEL_CLASS}>Game Name</label>
                            <Input
                              value={editGameForm.name}
                              onChange={(e) => setEditGameForm({ ...editGameForm, name: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className={LABEL_CLASS}>Short Code</label>
                            <Input
                              value={editGameForm.shortCode}
                              onChange={(e) =>
                                setEditGameForm({ ...editGameForm, shortCode: e.target.value.toUpperCase() })
                              }
                            />
                          </div>
                          <div>
                            <label className={LABEL_CLASS}>Default Format</label>
                            <Select
                              value={editGameForm.defaultFormat}
                              onChange={(e) =>
                                setEditGameForm({ ...editGameForm, defaultFormat: e.target.value })
                              }
                            >
                              <option value="SINGLE_ELIMINATION">Single Elimination</option>
                              <option value="DOUBLE_ELIMINATION">Double Elimination</option>
                              <option value="GROUP_STAGE_FINALS">Group Stage + Finals</option>
                              <option value="ROUND_ROBIN">Round Robin</option>
                              <option value="LOBBY_POINTS">Multi-Team Lobby Points</option>
                            </Select>
                          </div>
                          <div>
                            <label className={LABEL_CLASS}>Team Size</label>
                            <Input
                              type="number"
                              min={1}
                              value={editGameForm.teamSize}
                              onChange={(e) => setEditGameForm({ ...editGameForm, teamSize: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className={LABEL_CLASS}>Substitutes</label>
                            <Input
                              type="number"
                              min={0}
                              value={editGameForm.substitutesCount}
                              onChange={(e) =>
                                setEditGameForm({ ...editGameForm, substitutesCount: e.target.value })
                              }
                            />
                          </div>
                          <div>
                            <label className={LABEL_CLASS}>Win / Draw / Loss Pts</label>
                            <div className="grid grid-cols-3 gap-1.5">
                              <Input
                                type="number"
                                title="Win Points"
                                value={editGameForm.winPoints}
                                onChange={(e) =>
                                  setEditGameForm({ ...editGameForm, winPoints: e.target.value })
                                }
                              />
                              <Input
                                type="number"
                                title="Draw Points"
                                value={editGameForm.drawPoints}
                                onChange={(e) =>
                                  setEditGameForm({ ...editGameForm, drawPoints: e.target.value })
                                }
                              />
                              <Input
                                type="number"
                                title="Loss Points"
                                value={editGameForm.lossPoints}
                                onChange={(e) =>
                                  setEditGameForm({ ...editGameForm, lossPoints: e.target.value })
                                }
                              />
                            </div>
                          </div>
                          <div>
                            <label className={LABEL_CLASS}>Kill Points (BR)</label>
                            <Input
                              type="number"
                              value={editGameForm.killPoints}
                              onChange={(e) =>
                                setEditGameForm({ ...editGameForm, killPoints: e.target.value })
                              }
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className={LABEL_CLASS}>Competitive Match Modes (comma-separated)</label>
                            <Input
                              value={editGameForm.mapsAndModesText}
                              onChange={(e) =>
                                setEditGameForm({ ...editGameForm, mapsAndModesText: e.target.value })
                              }
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className={LABEL_CLASS}>In-Game Roles (comma-separated)</label>
                            <Input
                              value={editGameForm.rolesText}
                              onChange={(e) =>
                                setEditGameForm({ ...editGameForm, rolesText: e.target.value })
                              }
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className={LABEL_CLASS}>Tracked Stat Fields (comma-separated)</label>
                            <Input
                              value={editGameForm.statFieldsText}
                              onChange={(e) =>
                                setEditGameForm({ ...editGameForm, statFieldsText: e.target.value })
                              }
                            />
                          </div>
                          <div className="flex flex-col justify-end gap-1.5 text-xs font-semibold md:col-span-2">
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={editGameForm.matchModes.includes('MULTI_TEAM')}
                                onChange={(e) =>
                                  setEditGameForm({
                                    ...editGameForm,
                                    matchModes: e.target.checked
                                      ? ['HEAD_TO_HEAD', 'MULTI_TEAM']
                                      : ['HEAD_TO_HEAD'],
                                  })
                                }
                              />
                              Supports Multi-Team Lobbies
                            </label>
                            <div className="flex gap-4">
                              <label className="flex items-center gap-1.5">
                                <input
                                  type="checkbox"
                                  checked={editGameForm.supportsGroupStage}
                                  onChange={(e) =>
                                    setEditGameForm({ ...editGameForm, supportsGroupStage: e.target.checked })
                                  }
                                />
                                Group Stage
                              </label>
                              <label className="flex items-center gap-1.5">
                                <input
                                  type="checkbox"
                                  checked={editGameForm.supportsKnockout}
                                  onChange={(e) =>
                                    setEditGameForm({ ...editGameForm, supportsKnockout: e.target.checked })
                                  }
                                />
                                Knockout
                              </label>
                            </div>
                          </div>
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Rules / Notes</label>
                          <Textarea
                            rows={2}
                            value={editGameForm.rulesMarkdown}
                            onChange={(e) =>
                              setEditGameForm({ ...editGameForm, rulesMarkdown: e.target.value })
                            }
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingGameId(null);
                              setEditGameForm(null);
                            }}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={savingGameEdit}
                            onClick={() => saveGameEdit(g.id)}
                          >
                            {savingGameEdit ? 'Saving...' : 'Save Game'}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
        </div>
      </div>
    </div>
  );
}

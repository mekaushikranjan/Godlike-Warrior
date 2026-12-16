'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Gamepad2,
  GitBranch,
  Image as ImageIcon,
  Lock,
  Plus,
  PlusCircle,
  ShieldAlert,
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
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [createForm, setCreateForm] = useState({
    name: '',
    gameId: games[0]?.id || '',
    seasonId: seasons[0]?.id || '',
    level: 'CAMPUS',
    type: 'PIPELINE',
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
  });
  const [uploadingPoster, setUploadingPoster] = useState(false);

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
          ...createForm,
          gameId: createForm.gameId || games[0]?.id,
          seasonId: createForm.seasonId || null,
          maxSlots: Number(createForm.maxSlots),
          capPerCollege: Number(createForm.capPerCollege),
          startDate: new Date(createForm.startDate).toISOString(),
          endDate: new Date(createForm.endDate).toISOString(),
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
          <div className="flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-[#c6a15b]" />
            <h2 className="font-display text-2xl font-black uppercase">Create Tournament</h2>
          </div>

        <form onSubmit={createTournament} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
              onChange={(e) => setCreateForm({ ...createForm, gameId: e.target.value })}
            >
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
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
          <div>
            <label className={LABEL_CLASS}>Format *</label>
            <Select
              value={createForm.format}
              onChange={(e) => setCreateForm({ ...createForm, format: e.target.value })}
            >
              <option value="SINGLE_ELIMINATION">Single Elimination</option>
              <option value="DOUBLE_ELIMINATION">Double Elimination</option>
              <option value="SWISS_TO_PLAYOFFS">Swiss + Playoffs</option>
              <option value="LOBBY_POINTS">Lobby Points</option>
              <option value="GROUP_STAGE_FINALS">Group Stage + Finals</option>
            </Select>
          </div>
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
          <div>
            <label className={LABEL_CLASS}>Max Slots / Per College</label>
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="number"
                min={2}
                value={createForm.maxSlots}
                onChange={(e) =>
                  setCreateForm({ ...createForm, maxSlots: Number(e.target.value) })
                }
              />
              <Input
                type="number"
                min={1}
                value={createForm.capPerCollege}
                onChange={(e) =>
                  setCreateForm({ ...createForm, capPerCollege: Number(e.target.value) })
                }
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
          <div className="flex items-end">
            <Button type="submit" className="w-full gold-gradient font-bold text-black">
              Launch Tournament
            </Button>
          </div>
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
                    <span className="font-display text-xl font-black uppercase">{t.name}</span>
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

            {/* Entries */}
            {t.entries?.length > 0 && (
              <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                  Team Entries ({t.entries.length})
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  {t.entries.map((entry: any) => (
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
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => decideEntry(entry.id, 'REJECTED')}
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Matches & Scoring */}
            {t.matches?.length > 0 && (
              <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                  Matches &amp; Scoring ({t.matches.length})
                </div>
                <div className="space-y-2">
                  {t.matches.map((m: any) => {
                    const state = scoreInputs[m.id] || {
                      a: String(m.teamAScore ?? 0),
                      b: String(m.teamBScore ?? 0),
                      winnerId: m.winnerTeamId || '',
                      lock: true,
                    };
                    return (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 px-3 py-2.5 text-xs dark:border-neutral-800"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="neutral">{m.bracketSlot || `M${m.matchNumber}`}</Badge>
                          <span className="font-bold">
                            {m.teamA?.name || 'TBD'} vs {m.teamB?.name || 'BYE'}
                          </span>
                          <Badge tone={statusTone(m.status)}>{formatEnumLabel(m.status)}</Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            type="number"
                            className="w-16 text-center"
                            value={state.a}
                            onChange={(e) =>
                              setScoreInputs({
                                ...scoreInputs,
                                [m.id]: { ...state, a: e.target.value },
                              })
                            }
                          />
                          <span>:</span>
                          <Input
                            type="number"
                            className="w-16 text-center"
                            value={state.b}
                            onChange={(e) =>
                              setScoreInputs({
                                ...scoreInputs,
                                [m.id]: { ...state, b: e.target.value },
                              })
                            }
                          />
                          <Select
                            className="w-40"
                            value={state.winnerId}
                            onChange={(e) =>
                              setScoreInputs({
                                ...scoreInputs,
                                [m.id]: { ...state, winnerId: e.target.value },
                              })
                            }
                          >
                            <option value="">Select winner...</option>
                            {m.teamA && <option value={m.teamA.id}>{m.teamA.name}</option>}
                            {m.teamB && <option value={m.teamB.id}>{m.teamB.name}</option>}
                          </Select>
                          <Button size="sm" onClick={() => submitScore(m)}>
                            {m.status === 'LOCKED' ? (
                              <>
                                <Lock className="h-3 w-3" />
                                Propose Edit
                              </>
                            ) : (
                              'Save & Lock'
                            )}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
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

          <div className="space-y-2 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            {games.map((g) => (
              <div
                key={g.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-xs dark:border-neutral-800"
              >
                <div className="flex items-center gap-2.5">
                  {g.logoUrl ? (
                    <img
                      src={g.logoUrl}
                      alt={g.name}
                      className="h-8 w-8 rounded-lg border border-neutral-200 object-cover dark:border-neutral-800" loading="lazy" decoding="async"
                    />
                  ) : (
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-100 text-[10px] font-bold text-neutral-500 dark:bg-neutral-900">
                      {g.shortCode}
                    </div>
                  )}
                  <div>
                    <span className="font-bold">{g.name}</span>{' '}
                    <span className="text-neutral-500">
                      ({g.teamSize}v{g.teamSize} +{g.substitutesCount} subs)
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1 rounded-md border border-neutral-300 px-2 py-1 text-[11px] font-semibold hover:border-[#c6a15b] dark:border-neutral-700 cursor-pointer">
                    <Upload className="h-3 w-3 text-[#c6a15b]" />
                    <span>{g.logoUrl ? 'Change Logo' : 'Logo'}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={(e) => updateGameLogo(g.id, e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1 rounded-md border border-neutral-300 px-2 py-1 text-[11px] font-semibold hover:border-[#c6a15b] dark:border-neutral-700 cursor-pointer">
                    <Upload className="h-3 w-3 text-[#c6a15b]" />
                    <span>{g.bannerUrl ? 'Change Banner' : 'Banner'}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={(e) => updateGameBanner(g.id, e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                  <Badge tone="gold">{g.shortCode}</Badge>
                </div>
              </div>
            ))}
          </div>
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
        </Card>
      </div>
    </div>
  );
}

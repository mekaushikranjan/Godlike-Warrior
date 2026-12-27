'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, GitBranch, Layers, Plus, Trash2, Users } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatEnumLabel } from '@/lib/format';
import { Badge, Button, Input, Select, statusTone } from '@/components/ui/primitives';
import { Skeleton } from '@/components/ui/skeleton';

export function TournamentStagesPanel({
  tournamentId,
  onNotify,
}: {
  tournamentId: string;
  onNotify: (msg: string | null, err?: string | null) => void;
}) {
  const [stages, setStages] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [newFormat, setNewFormat] = useState('SINGLE_ELIMINATION');
  const [newQualifyCount, setNewQualifyCount] = useState(8);
  const [numGroups, setNumGroups] = useState(4);
  const [allocationMethod, setAllocationMethod] = useState('SNAKE');
  const [qualifyPerGroup, setQualifyPerGroup] = useState(2);
  const [doubleRoundRobin, setDoubleRoundRobin] = useState(false);
  const [knockoutFormat, setKnockoutFormat] = useState('SINGLE_ELIMINATION');
  const [busy, setBusy] = useState(false);

  const loadStages = useCallback(async () => {
    setLoading(true);
    try {
      const [stagesRes, groupsRes] = await Promise.all([
        apiFetch<{ stages: any[] }>(`/tournaments/${tournamentId}/stages`),
        apiFetch<{ groups: any[] }>(`/tournaments/${tournamentId}/groups`),
      ]);
      setStages(stagesRes.stages || []);
      setGroups(groupsRes.groups || []);
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setLoading(false);
    }
  }, [tournamentId, onNotify]);

  useEffect(() => {
    loadStages();
  }, [loadStages]);

  async function createStage(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    onNotify(null, null);
    setBusy(true);
    try {
      await apiFetch(`/tournaments/${tournamentId}/stages`, {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          order: stages.length + 1,
          format: newFormat,
          qualifyCount: Number(newQualifyCount),
        }),
      });
      setNewName('');
      onNotify('Tournament stage added.');
      await loadStages();
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setBusy(false);
    }
  }

  async function importEntries(stageId: string) {
    onNotify(null, null);
    setBusy(true);
    try {
      const res = await apiFetch<{ count: number }>(
        `/tournaments/${tournamentId}/stages/${stageId}/teams`,
        {
          method: 'POST',
          body: JSON.stringify({ mode: 'FROM_ENTRIES' }),
        }
      );
      onNotify(`Imported ${res.count} approved teams into this stage.`);
      await loadStages();
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setBusy(false);
    }
  }

  async function promoteFromPrev(stageId: string, sourceStageId: string) {
    onNotify(null, null);
    setBusy(true);
    try {
      const res = await apiFetch<{ count: number }>(
        `/tournaments/${tournamentId}/stages/${stageId}/teams`,
        {
          method: 'POST',
          body: JSON.stringify({ mode: 'PROMOTE_FROM_STAGE', sourceStageId }),
        }
      );
      onNotify(`Qualified top ${res.count} teams into the next stage.`);
      await loadStages();
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setBusy(false);
    }
  }

  async function seedStageMatches(stageId: string) {
    onNotify(null, null);
    setBusy(true);
    try {
      const res = await apiFetch<{ seededMatches: number }>(
        `/tournaments/${tournamentId}/stages/${stageId}/seed-matches`,
        { method: 'POST' }
      );
      onNotify(`Seeded ${res.seededMatches} matches for this stage.`);
      await loadStages();
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateTeamStatus(stageId: string, stageTeamId: string, status: string) {
    onNotify(null, null);
    try {
      await apiFetch(`/tournaments/${tournamentId}/stages/${stageId}/teams/${stageTeamId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadStages();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function deleteStage(stageId: string) {
    onNotify(null, null);
    try {
      await apiFetch(`/tournaments/${tournamentId}/stages/${stageId}`, { method: 'DELETE' });
      onNotify('Stage deleted.');
      await loadStages();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function generateGroups() {
    onNotify(null, null);
    setBusy(true);
    try {
      await apiFetch(`/tournaments/${tournamentId}/groups/generate`, {
        method: 'POST',
        body: JSON.stringify({
          numGroups: Number(numGroups),
          allocationMethod,
          qualifyPerGroup: Number(qualifyPerGroup),
          doubleRoundRobin,
          generateFixtures: true,
        }),
      });
      onNotify('Groups and round-robin fixtures generated.');
      await loadStages();
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setBusy(false);
    }
  }

  async function qualifyToKnockout() {
    onNotify(null, null);
    setBusy(true);
    try {
      await apiFetch(`/tournaments/${tournamentId}/qualify`, {
        method: 'POST',
        body: JSON.stringify({
          knockoutFormat,
          qualifyPerGroup: Number(qualifyPerGroup),
        }),
      });
      onNotify('Qualified top teams and generated knockout bracket.');
      await loadStages();
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setBusy(false);
    }
  }

  async function seedFullKnockout() {
    onNotify(null, null);
    setBusy(true);
    try {
      await apiFetch(`/tournaments/${tournamentId}/seed-bracket`, {
        method: 'POST',
        body: JSON.stringify({ format: knockoutFormat }),
      });
      onNotify('Full knockout bracket seeded.');
      await loadStages();
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 border-t border-neutral-200 pt-4 dark:border-neutral-800">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#c6a15b]">
        <Layers className="h-4 w-4" />
        Group Stage, Qualification &amp; Knockout Engine ({stages.length} stages • {groups.length} groups)
      </div>

      {/* Group Stage & Knockout Controls */}
      <div className="grid gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 dark:border-neutral-800 dark:bg-neutral-950 sm:grid-cols-12">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-[10px] font-bold uppercase text-neutral-500">Groups</label>
          <Input type="number" min={1} value={numGroups} onChange={(e) => setNumGroups(Number(e.target.value))} />
        </div>
        <div className="sm:col-span-3">
          <label className="mb-1 block text-[10px] font-bold uppercase text-neutral-500">Allocation</label>
          <Select value={allocationMethod} onChange={(e) => setAllocationMethod(e.target.value)}>
            <option value="SNAKE">Snake Seeding</option>
            <option value="SEEDED">Seeded</option>
            <option value="RANDOM">Random Draw</option>
            <option value="MANUAL">Manual</option>
          </Select>
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-[10px] font-bold uppercase text-neutral-500">Qualify / Grp</label>
          <Input type="number" min={1} value={qualifyPerGroup} onChange={(e) => setQualifyPerGroup(Number(e.target.value))} />
        </div>
        <div className="sm:col-span-3">
          <label className="mb-1 block text-[10px] font-bold uppercase text-neutral-500">Knockout Format</label>
          <Select value={knockoutFormat} onChange={(e) => setKnockoutFormat(e.target.value)}>
            <option value="SINGLE_ELIMINATION">Single Elimination</option>
            <option value="DOUBLE_ELIMINATION">Double Elimination</option>
          </Select>
        </div>
        <div className="flex items-end sm:col-span-2">
          <label className="flex h-10 items-center gap-1.5 text-[11px] font-semibold">
            <input type="checkbox" checked={doubleRoundRobin} onChange={(e) => setDoubleRoundRobin(e.target.checked)} />
            2x RR
          </label>
        </div>
        <div className="flex flex-wrap gap-2 sm:col-span-12">
          <Button type="button" size="sm" disabled={busy} onClick={generateGroups} className="gold-gradient text-black font-bold">
            Generate Groups &amp; Fixtures
          </Button>
          <Button type="button" size="sm" variant="secondary" disabled={busy || groups.length === 0} onClick={qualifyToKnockout}>
            Qualify Top Teams → Knockout
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={seedFullKnockout}>
            Seed Direct Knockout Bracket
          </Button>
        </div>
      </div>

      {groups.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {groups.map((grp) => (
            <div key={grp.id} className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-display text-sm font-black uppercase text-[#c6a15b]">{grp.name}</span>
                <span className="text-[11px] text-neutral-500">{grp.teams?.length ?? 0} teams • {grp.matches?.length ?? 0} matches</span>
              </div>
              <div className="space-y-1 text-xs">
                {(grp.teams || []).map((st: any) => (
                  <div key={st.id} className="flex items-center justify-between rounded bg-neutral-50 px-2 py-1 dark:bg-neutral-900">
                    <span className="font-semibold">{st.rank ? `#${st.rank} ` : ''}{st.team?.name}</span>
                    <span className="text-[11px] text-neutral-500">{st.points ?? 0} pts ({st.wins ?? 0}W-{st.losses ?? 0}L)</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Stage Form (manual stage name) */}
      <form
        onSubmit={createStage}
        className="grid gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 dark:border-neutral-800 dark:bg-neutral-950 sm:grid-cols-12"
      >
        <div className="sm:col-span-5">
          <Input
            required
            placeholder="Stage name (e.g. Open Qualifiers, Playoffs, Grand Finals)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
        </div>
        <div className="sm:col-span-3">
          <Select value={newFormat} onChange={(e) => setNewFormat(e.target.value)}>
            <option value="SINGLE_ELIMINATION">Single Elimination</option>
            <option value="DOUBLE_ELIMINATION">Double Elimination</option>
            <option value="SWISS_TO_PLAYOFFS">Swiss</option>
            <option value="GROUP_STAGE_FINALS">Group Stage</option>
            <option value="LOBBY_POINTS">Lobby Points</option>
          </Select>
        </div>
        <div className="sm:col-span-2">
          <Input
            type="number"
            min={1}
            title="Top N teams qualifying to next stage"
            placeholder="Top N"
            value={newQualifyCount}
            onChange={(e) => setNewQualifyCount(Number(e.target.value))}
          />
        </div>
        <div className="sm:col-span-2">
          <Button type="submit" size="sm" disabled={busy} className="h-10 w-full gold-gradient text-black font-bold">
            <Plus className="h-3.5 w-3.5" />
            Add Stage
          </Button>
        </div>
      </form>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : stages.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-300 p-4 text-center text-xs text-neutral-500 dark:border-neutral-800">
          No stages added yet. Create Stage 1 (e.g. &quot;Open Qualifiers&quot;) above.
        </div>
      ) : (
        <div className="space-y-3">
          {stages.map((st, idx) => {
            const prevStage = idx > 0 ? stages[idx - 1] : null;
            return (
              <div
                key={st.id}
                className="space-y-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="gold">Stage {st.order}</Badge>
                    <span className="font-display text-lg font-black uppercase">{st.name}</span>
                    <Badge tone={statusTone(st.status)}>{formatEnumLabel(st.status)}</Badge>
                    <span className="text-xs text-neutral-500">
                      {formatEnumLabel(st.format)} • Top {st.qualifyCount} advance •{' '}
                      {st.teams?.length ?? 0} teams • {st.matches?.length ?? 0} matches
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {idx === 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => importEntries(st.id)}
                      >
                        <Users className="h-3.5 w-3.5" />
                        Import Approved Entries
                      </Button>
                    )}
                    {prevStage && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => promoteFromPrev(st.id, prevStage.id)}
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                        Qualify Top {prevStage.qualifyCount} from {prevStage.name}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => seedStageMatches(st.id)}
                    >
                      <GitBranch className="h-3.5 w-3.5" />
                      Seed Matches
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => deleteStage(st.id)}
                      title="Delete stage"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {st.teams?.length > 0 && (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {st.teams.map((stTeam: any) => (
                      <div
                        key={stTeam.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs dark:border-neutral-800"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold">
                            #{stTeam.seed ?? '-'} {stTeam.team?.name}
                          </div>
                          <div className="truncate text-[11px] text-neutral-500">
                            {stTeam.team?.college?.name}
                          </div>
                        </div>
                        <select
                          value={stTeam.status}
                          onChange={(e) => updateTeamStatus(st.id, stTeam.id, e.target.value)}
                          aria-label={`Status for ${stTeam.team?.name}`}
                          className="rounded border border-neutral-300 bg-white px-1.5 py-0.5 text-[10px] font-bold dark:border-neutral-700 dark:bg-black"
                        >
                          <option value="ACTIVE">Active</option>
                          <option value="QUALIFIED">Qualified</option>
                          <option value="ELIMINATED">Eliminated</option>
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

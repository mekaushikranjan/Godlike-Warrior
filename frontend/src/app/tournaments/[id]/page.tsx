'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { useTournamentRealtime } from '@/lib/realtime/socket-hooks';
import { Radio, MapPin, CalendarDays, Users, Handshake, ExternalLink } from 'lucide-react';
import { formatDateRange, formatEnumLabel } from '@/lib/format';
import { Badge, Card, statusTone } from '@/components/ui/primitives';
import { getTournamentBanner } from '@/components/tournament-card';
import { KnockoutBracket } from '@/components/knockout-bracket';
import { DetailPageSkeleton } from '@/components/ui/skeleton';

type PublicTab = 'OVERVIEW' | 'GROUPS' | 'STANDINGS' | 'BRACKETS' | 'TEAMS' | 'MATCHES' | 'RESULTS' | 'SPONSORS';

export default function TournamentDetailPage() {
  const params = useParams<{ id: string }>();
  const [tournament, setTournament] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<PublicTab>('OVERVIEW');
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [activeStageId, setActiveStageId] = useState<string | null>(null);

  const load = useCallback(() => {
    apiFetch<{ tournament: any }>(`/public/tournaments/${params.id}`).then((d) => {
      setTournament(d.tournament);
      if (d.tournament?.groups?.length > 0) {
        setActiveGroupId((prev) => prev && d.tournament.groups.some((g: any) => g.id === prev) ? prev : d.tournament.groups[0].id);
      }
      if (d.tournament?.stages?.length > 0) {
        setActiveStageId((prev) => {
          if (prev && d.tournament.stages.some((s: any) => s.id === prev)) return prev;
          const active = d.tournament.stages.find((s: any) => s.status === 'ACTIVE');
          return active?.id || d.tournament.stages[0].id;
        });
      }
    });
  }, [params.id]);

  const { connected: liveConnected } = useTournamentRealtime(params.id, load);

  useEffect(() => {
    load();
  }, [load]);

  if (!tournament) {
    return <DetailPageSkeleton />;
  }

  const banner = getTournamentBanner(tournament.level, tournament.bannerUrl);

  return (
    <div className="pb-16">
      {/* Tournament Hero Banner */}
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black px-6 py-14 text-white">
        <img
          src={banner}
          alt={tournament.name}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-45" loading="lazy" decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/50" />

        <div className="relative z-10 mx-auto max-w-6xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#f3d383]">
              {tournament.game?.logoUrl && (
                <img
                  src={tournament.game.logoUrl}
                  alt={tournament.game.name}
                  className="h-6 w-6 rounded-md object-cover ring-1 ring-[#c6a15b]/40" loading="lazy" decoding="async"
                />
              )}
              <span>
                {tournament.game?.name} • {formatEnumLabel(tournament.level)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
              <Radio className="h-3.5 w-3.5" />
              {liveConnected ? 'Live Updates Active' : 'Connecting...'}
            </span>
          </div>

          <h1 className="font-display text-4xl font-black italic uppercase tracking-tight sm:text-5xl">
            {tournament.name}
          </h1>

          <div className="flex flex-wrap items-center gap-5 text-xs text-neutral-200">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#c6a15b]" />
              {formatEnumLabel(tournament.venueOrOnline)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-[#c6a15b]" />
              {formatDateRange(tournament.startDate, tournament.endDate)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-[#c6a15b]" />
              {formatEnumLabel(tournament.format)} • {tournament.maxSlots} Slots
              {(tournament.type === 'OPEN' || tournament.eligibilityRules?.openForAll)
                ? ' • Open for All'
                : ` • Max ${tournament.capPerCollege} teams/college`}
            </span>
          </div>

          {(tournament.prizes?.pool ||
            tournament.prizes?.summary ||
            tournament.prizes?.champions ||
            tournament.prizes?.qualifiedTeams?.length > 0) && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              {(tournament.prizes?.pool || tournament.prizes?.summary) && (
                <span className="rounded-full border border-[#c6a15b]/40 bg-[#c6a15b]/15 px-3 py-1 font-bold text-[#f3d383]">
                  {tournament.prizes.summary || `Prizepool: ${tournament.prizes.pool}`}
                </span>
              )}
              {tournament.prizes?.champions && (
                <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 font-bold text-emerald-300">
                  Champions: {tournament.prizes.champions}
                </span>
              )}
              {tournament.prizes?.runnersUp && (
                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 font-semibold text-neutral-200">
                  Runners Up: {tournament.prizes.runnersUp}
                </span>
              )}
              {Array.isArray(tournament.prizes?.qualifiedTeams) &&
                tournament.prizes.qualifiedTeams.length > 0 && (
                  <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 font-bold text-emerald-300">
                    Qualified: {tournament.prizes.qualifiedTeams.join(', ')}
                  </span>
                )}
            </div>
          )}

          {tournament.sponsorOpen && (
            <div className="pt-2">
              <Link
                href={`/sponsors/apply?tournamentId=${tournament.id}`}
                className="inline-flex items-center gap-2 rounded-xl bg-[#c6a15b] px-4 py-2 text-xs font-bold uppercase tracking-wider text-black transition hover:bg-[#d4af69]"
              >
                <Handshake className="h-4 w-4" />
                Sponsor This Tournament
              </Link>
            </div>
          )}
        </div>
      </section>

      {tournament.sponsors?.length > 0 && (
        <div className="mx-auto mt-8 max-w-6xl px-4">
          <Card className="space-y-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
                  Official Event Partners
                </div>
                <h2 className="font-display text-2xl font-black uppercase">
                  Tournament Sponsors
                </h2>
              </div>
              {tournament.sponsorOpen && (
                <Link
                  href={`/sponsors/apply?tournamentId=${tournament.id}`}
                  className="text-xs font-bold uppercase tracking-wider text-amber-700 hover:underline dark:text-[#f3d383]"
                >
                  Apply to Sponsor →
                </Link>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {tournament.sponsors.map((sp: any) => (
                <div
                  key={sp.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {sp.logoUrl ? (
                      <img
                        src={sp.logoUrl}
                        alt={sp.companyName}
                        className="h-10 w-14 shrink-0 rounded-lg bg-black p-1 object-contain" loading="lazy" decoding="async"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-black font-display text-xs font-black text-[#f3d383]">
                        {sp.companyName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">{sp.companyName}</div>
                      <div className="text-[10px] font-semibold uppercase text-[#c6a15b]">
                        {formatEnumLabel(sp.tier)}
                      </div>
                    </div>
                  </div>
                  {sp.websiteUrl && (
                    <a
                      href={sp.websiteUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() =>
                        apiFetch(`/public/sponsors/${sp.id}/click`, { method: 'POST' }).catch(
                          () => {}
                        )
                      }
                      aria-label={`Visit ${sp.companyName}`}
                      className="text-neutral-400 hover:text-[#c6a15b]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {(() => {
        const stages: any[] = tournament.stages || [];
        const groups: any[] = tournament.groups || [];
        const allMatches: any[] = tournament.matches || [];
        const bracketMatches = allMatches.filter((m) => !m.groupId);
        const completedMatches = allMatches.filter((m) => m.status === 'COMPLETED' || m.status === 'LOCKED');
        const activeMatches = allMatches.filter((m) => m.status !== 'COMPLETED' && m.status !== 'LOCKED');
        const activeStage = stages.find((s) => s.id === activeStageId) || stages[0] || null;
        const activeGroup = groups.find((g) => g.id === activeGroupId) || groups[0] || null;
        const displayedMatches = activeStage ? activeStage.matches || [] : allMatches;
        const displayedTeams = activeStage ? activeStage.teams || [] : tournament.entries || [];

        const entryCount = tournament.entries?.length ?? 0;
        const sponsorCount = tournament.sponsorApplications?.length ?? 0;

        const tabs: Array<{ id: PublicTab; label: string }> = [
          { id: 'OVERVIEW', label: 'Overview' },
          ...(groups.length > 0 ? [{ id: 'GROUPS' as PublicTab, label: `Groups (${groups.length})` }] : []),
          ...(groups.length > 0 ? [{ id: 'STANDINGS' as PublicTab, label: 'Standings' }] : []),
          ...(bracketMatches.length > 0 ? [{ id: 'BRACKETS' as PublicTab, label: 'Brackets' }] : []),
          ...(entryCount > 0 ? [{ id: 'TEAMS' as PublicTab, label: `Teams (${entryCount})` }] : []),
          ...(activeMatches.length > 0 ? [{ id: 'MATCHES' as PublicTab, label: `Matches (${activeMatches.length})` }] : []),
          ...(completedMatches.length > 0 ? [{ id: 'RESULTS' as PublicTab, label: `Results (${completedMatches.length})` }] : []),
          ...(sponsorCount > 0 ? [{ id: 'SPONSORS' as PublicTab, label: `Sponsors (${sponsorCount})` }] : []),
        ];

        return (
          <div className="mx-auto mt-8 max-w-6xl space-y-6 px-4">
            {/* Dynamic Tournament Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-neutral-200 bg-white p-2 dark:border-neutral-800 dark:bg-black">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                    activeTab === tab.id
                      ? 'gold-gradient text-black shadow'
                      : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'GROUPS' && groups.length > 0 && (
              <div className="space-y-4">
                {groups.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {groups.map((grp) => (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => setActiveGroupId(grp.id)}
                        className={`rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                          activeGroup?.id === grp.id
                            ? 'gold-gradient text-black'
                            : 'border border-neutral-300 text-neutral-600 dark:border-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        {grp.name}
                      </button>
                    ))}
                  </div>
                )}
                {activeGroup && (() => {
                  const sortedTeams = [...(activeGroup.teams || [])].sort(
                    (a: any, b: any) =>
                      (a.rank ?? 999) - (b.rank ?? 999) ||
                      (b.points ?? 0) - (a.points ?? 0)
                  );
                  const sortedMatches = [...(activeGroup.matches || [])].sort(
                    (a: any, b: any) =>
                      (a.roundNumber ?? 0) - (b.roundNumber ?? 0) ||
                      (a.matchNumber ?? 0) - (b.matchNumber ?? 0)
                  );
                  return (
                    <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
                      <Card className="space-y-4 p-5 lg:col-span-6">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                              Group Standings
                            </div>
                            <h3 className="font-display text-xl font-black uppercase text-[#c6a15b]">
                              {activeGroup.name}
                            </h3>
                          </div>
                          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-500">
                            Top {activeGroup.qualifyCount ?? 2} Qualify
                          </span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-neutral-200 text-[10px] font-bold uppercase text-neutral-500 dark:border-neutral-800">
                                <th className="py-2.5 pr-2">#</th>
                                <th className="py-2.5 pr-2">Team</th>
                                <th className="py-2.5 px-2 text-right">MP</th>
                                <th className="py-2.5 px-2 text-right">W-L</th>
                                <th className="py-2.5 px-2 text-right">GW-GL</th>
                                <th className="py-2.5 px-2 text-right">GD</th>
                                <th className="py-2.5 pl-2 text-right">Pts</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                              {sortedTeams.map((st: any, i: number) => {
                                const diff = (st.scoreFor ?? 0) - (st.scoreAgainst ?? 0);
                                const isQual = i < (activeGroup.qualifyCount ?? 2);
                                return (
                                  <tr
                                    key={st.id}
                                    className={isQual ? 'bg-emerald-500/5' : ''}
                                  >
                                    <td className="py-2.5 pr-2 font-bold tabular-nums">
                                      <span className={isQual ? 'text-emerald-500' : ''}>
                                        #{st.rank || i + 1}
                                      </span>
                                    </td>
                                    <td className="py-2.5 pr-2 font-semibold text-neutral-900 dark:text-white">
                                      {st.team?.name}
                                    </td>
                                    <td className="py-2.5 px-2 text-right tabular-nums">
                                      {st.played ?? 0}
                                    </td>
                                    <td className="py-2.5 px-2 text-right tabular-nums">
                                      {st.wins ?? 0}-{st.losses ?? 0}
                                    </td>
                                    <td className="py-2.5 px-2 text-right tabular-nums">
                                      {st.scoreFor ?? 0}-{st.scoreAgainst ?? 0}
                                    </td>
                                    <td
                                      className={`py-2.5 px-2 text-right font-semibold tabular-nums ${
                                        diff > 0
                                          ? 'text-emerald-500'
                                          : diff < 0
                                            ? 'text-rose-500'
                                            : 'text-neutral-500'
                                      }`}
                                    >
                                      {diff > 0 ? `+${diff}` : diff}
                                    </td>
                                    <td className="py-2.5 pl-2 text-right font-black tabular-nums text-[#c6a15b]">
                                      {st.points ?? 0}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </Card>

                      <Card className="space-y-4 p-5 lg:col-span-6">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                              Match Log
                            </div>
                            <h3 className="font-display text-xl font-black uppercase">
                              Fixtures & Results ({sortedMatches.length})
                            </h3>
                          </div>
                        </div>
                        <div className="max-h-[440px] space-y-2 overflow-y-auto pr-1">
                          {sortedMatches.map((m: any) => {
                            const aWon = m.winnerTeamId && m.winnerTeamId === m.teamAId;
                            const bWon = m.winnerTeamId && m.winnerTeamId === m.teamBId;
                            return (
                              <div
                                key={m.id}
                                className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50/70 px-3.5 py-2.5 text-xs dark:border-neutral-800 dark:bg-neutral-950/60"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                                    <span>{m.bracketSlot || `R${m.roundNumber}-M${m.matchNumber}`}</span>
                                    {m.playerStats?.forfeitedTeam && (
                                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] text-amber-500">
                                        Forfeit
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-1.5 truncate">
                                    <span className={aWon ? 'font-bold text-[#c6a15b]' : 'font-medium'}>
                                      {m.teamA?.name || 'TBD'}
                                    </span>
                                    <span className="text-neutral-400">vs</span>
                                    <span className={bWon ? 'font-bold text-[#c6a15b]' : 'font-medium'}>
                                      {m.teamB?.name || 'TBD'}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-2.5">
                                  <span className="rounded-lg bg-neutral-200/80 px-2.5 py-1 font-mono text-xs font-black tabular-nums dark:bg-neutral-900">
                                    {m.teamAScore ?? 0} – {m.teamBScore ?? 0}
                                  </span>
                                  <Badge tone={statusTone(m.status)}>{formatEnumLabel(m.status)}</Badge>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </Card>
                    </div>
                  );
                })()}
              </div>
            )}

            {activeTab === 'STANDINGS' && (
              <div className={`grid gap-6 ${groups.length > 1 ? 'lg:grid-cols-2' : 'lg:grid-cols-1'}`}>
                {groups.map((grp) => (
                  <Card key={grp.id} className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-lg font-black uppercase text-[#c6a15b]">{grp.name}</h3>
                      <span className="text-[11px] font-bold text-emerald-500">Top {grp.qualifyCount} Qualify</span>
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-neutral-200 text-[10px] font-bold uppercase text-neutral-500 dark:border-neutral-800">
                          <th className="py-2 pr-2">#</th>
                          <th className="py-2 pr-2">Team</th>
                          <th className="py-2 px-2 text-right">P</th>
                          <th className="py-2 px-2 text-right">W</th>
                          <th className="py-2 px-2 text-right">D</th>
                          <th className="py-2 px-2 text-right">L</th>
                          <th className="py-2 pl-2 text-right">Pts</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                        {(grp.teams || []).map((st: any, i: number) => (
                          <tr key={st.id} className={i < (grp.qualifyCount ?? 2) ? 'bg-emerald-500/5' : ''}>
                            <td className="py-2 pr-2 font-bold">{st.rank || i + 1}</td>
                            <td className="py-2 pr-2 font-semibold">{st.team?.name}</td>
                            <td className="py-2 px-2 text-right">{st.played ?? 0}</td>
                            <td className="py-2 px-2 text-right">{st.wins ?? 0}</td>
                            <td className="py-2 px-2 text-right">{st.draws ?? 0}</td>
                            <td className="py-2 px-2 text-right">{st.losses ?? 0}</td>
                            <td className="py-2 pl-2 text-right font-black text-[#c6a15b]">{st.points ?? 0}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </Card>
                ))}
              </div>
            )}

            {activeTab === 'BRACKETS' && (
              <Card className="p-6">
                <KnockoutBracket
                  matches={bracketMatches}
                  stages={stages}
                  championName={tournament.prizes?.champions || null}
                />
              </Card>
            )}

            {(activeTab === 'TEAMS' || activeTab === 'SPONSORS') && (
              <Card className="space-y-4">
                <h2 className="font-display text-xl font-black uppercase">
                  {activeTab === 'TEAMS' ? `Registered Teams (${tournament.entries?.length ?? 0})` : 'Official Sponsors'}
                </h2>
                {activeTab === 'TEAMS' ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {(tournament.entries || []).map((item: any) => (
                      <div key={item.id} className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 p-3 text-sm dark:border-neutral-800">
                        <div className="min-w-0">
                          <div className="truncate font-bold">{item.team?.name}</div>
                          <div className="truncate text-xs text-neutral-500">{item.college?.name}</div>
                        </div>
                        {item.seed && <Badge tone="gold">#{item.seed}</Badge>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {(tournament.sponsorApplications || []).map((sp: any) => (
                      <div key={sp.id} className="flex items-center gap-3 rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
                        {sp.logoUrl && <img src={sp.logoUrl} alt={sp.companyName} className="h-10 w-10 rounded object-contain" loading="lazy" />}
                        <div>
                          <div className="font-bold text-sm">{sp.companyName}</div>
                          <div className="text-[11px] uppercase text-[#c6a15b]">{formatEnumLabel(sp.tier)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}

            {(activeTab === 'OVERVIEW' || activeTab === 'MATCHES' || activeTab === 'RESULTS') && (
              <>
            {activeTab === 'OVERVIEW' && stages.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-neutral-200 bg-white p-2 dark:border-neutral-800 dark:bg-black">
                {stages.map((st) => {
                  const selected = activeStage?.id === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setActiveStageId(st.id)}
                      className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                        selected
                          ? 'gold-gradient text-black shadow'
                          : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-900 dark:hover:text-white'
                      }`}
                    >
                      <span>
                        Stage {st.order}: {st.name}
                      </span>
                      <span className="rounded bg-black/15 px-1.5 py-0.5 text-[10px]">
                        {st.teams?.length ?? 0}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className={`grid gap-6 lg:items-start ${displayedTeams.length > 0 ? 'lg:grid-cols-3' : 'lg:grid-cols-1'}`}>
              <Card className={`${displayedTeams.length > 0 ? 'lg:col-span-2' : ''} space-y-4 p-5`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                      {activeTab === 'OVERVIEW' ? 'Tournament Overview' : 'Schedule & Scores'}
                    </div>
                    <h2 className="font-display text-xl font-black uppercase">
                      {activeTab === 'RESULTS'
                        ? 'Completed Match Results'
                        : activeTab === 'MATCHES'
                          ? 'Upcoming & Live Matches'
                          : activeStage
                            ? `${activeStage.name} — Matches`
                            : 'Tournament Details'}
                    </h2>
                  </div>
                  {activeStage && activeTab === 'OVERVIEW' && (
                    <div className="flex items-center gap-2">
                      <Badge tone="neutral">{formatEnumLabel(activeStage.format)}</Badge>
                      <Badge tone={statusTone(activeStage.status)}>
                        {formatEnumLabel(activeStage.status)}
                      </Badge>
                    </div>
                  )}
                </div>

                {(() => {
                  const list =
                    activeTab === 'RESULTS'
                      ? completedMatches
                      : activeTab === 'MATCHES'
                        ? activeMatches
                        : displayedMatches;
                  if (list.length === 0) {
                    const igPosts: string[] = Array.isArray(tournament.eligibilityRules?.instagramPosts)
                      ? tournament.eligibilityRules.instagramPosts
                      : [];
                    return (
                      <div className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-neutral-950">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Status</div>
                            <div className="mt-1 text-sm font-bold">{formatEnumLabel(tournament.status)}</div>
                          </div>
                          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-neutral-950">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Total Slots</div>
                            <div className="mt-1 text-sm font-bold">{tournament.maxSlots} Slots</div>
                          </div>
                          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-neutral-950">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Format</div>
                            <div className="mt-1 text-sm font-bold">{formatEnumLabel(tournament.format)}</div>
                          </div>
                        </div>
                        {tournament.eligibilityRules?.organizer && (
                          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-xs dark:border-neutral-800 dark:bg-neutral-950">
                            <span className="font-bold uppercase tracking-wider text-neutral-500">Hosted By: </span>
                            <span className="font-semibold text-neutral-900 dark:text-white">
                              {tournament.eligibilityRules.organizer}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  }
                  return (
                    <div className="max-h-[500px] space-y-2.5 overflow-y-auto pr-1">
                      {list.map((m: any) => {
                        const aWon = m.winnerTeamId && m.winnerTeamId === m.teamAId;
                        const bWon = m.winnerTeamId && m.winnerTeamId === m.teamBId;
                        const showColleges =
                          m.teamA?.college?.name &&
                          m.teamB?.college?.name &&
                          m.teamA.college.name !== m.teamB.college.name;
                        return (
                          <div
                            key={m.id}
                            className="flex flex-col justify-between gap-2 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 dark:border-neutral-800 dark:bg-neutral-950/60 sm:flex-row sm:items-center"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                                <span className="font-bold uppercase tracking-wider">
                                  {m.bracketSlot || `R${m.roundNumber}-M${m.matchNumber}`}
                                </span>
                                <Badge tone={statusTone(m.status)}>{formatEnumLabel(m.status)}</Badge>
                                {m.playerStats?.forfeitedTeam && (
                                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-500">
                                    Forfeit
                                  </span>
                                )}
                              </div>
                              {m.participants?.length > 0 ? (
                                <div className="mt-1 text-xs font-semibold">
                                  Multi-Team Lobby ({m.participants.length} squads)
                                </div>
                              ) : (
                                <>
                                  <div className="mt-1 text-sm">
                                    <span className={aWon ? 'font-bold text-[#c6a15b]' : 'font-semibold'}>
                                      {m.teamA?.name || 'TBD'}
                                    </span>{' '}
                                    <span className="text-neutral-400">vs</span>{' '}
                                    <span className={bWon ? 'font-bold text-[#c6a15b]' : 'font-semibold'}>
                                      {m.teamB?.name || 'BYE'}
                                    </span>
                                  </div>
                                  {showColleges && (
                                    <div className="text-xs text-neutral-500 dark:text-neutral-400">
                                      {m.teamA.college.name} vs {m.teamB.college.name}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="font-mono text-lg font-black tabular-nums">
                                {m.teamAScore ?? 0} – {m.teamBScore ?? 0}
                              </div>
                              {m.winnerTeam && (
                                <div className="text-[11px] font-semibold text-emerald-500">
                                  Winner: {m.winnerTeam.name}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </Card>

              {displayedTeams.length > 0 && (
              <Card className="space-y-3 p-5">
                <h2 className="font-display text-lg font-black uppercase">
                  {activeStage ? `${activeStage.name} Teams` : 'Registered Teams'} (
                  {displayedTeams.length})
                </h2>
                <div className="max-h-[500px] space-y-2 overflow-y-auto pr-1">
                    {displayedTeams.map((item: any) => {
                      const team = item.team;
                      const college = item.college || team?.college;
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm dark:border-neutral-800 dark:bg-black"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium">{team?.name}</div>
                            <div className="truncate text-xs text-neutral-600 dark:text-neutral-300">
                              {college?.name}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {item.seed && <Badge tone="neutral">#{item.seed}</Badge>}
                            {activeStage && (
                              <Badge tone={statusTone(item.status)}>
                                {formatEnumLabel(item.status)}
                              </Badge>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
              </Card>
              )}
            </div>

            {activeTab === 'OVERVIEW' &&
              Array.isArray(tournament.eligibilityRules?.instagramPosts) &&
              tournament.eligibilityRules.instagramPosts.length > 0 && (
                <Card className="space-y-4 p-5">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                      Media &amp; Socials
                    </div>
                    <h3 className="font-display text-xl font-black uppercase">
                      Official Highlights ({tournament.eligibilityRules.instagramPosts.length})
                    </h3>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {tournament.eligibilityRules.instagramPosts.map((rawItem: any, idx: number) => {
                      const url = typeof rawItem === 'string' ? rawItem : rawItem?.url;
                      const imageUrl = typeof rawItem === 'object' ? rawItem?.imageUrl : null;
                      const match =
                        typeof url === 'string'
                          ? url.match(/instagram\.com\/(?:p|reel)\/([^/?#]+)/i)
                          : null;
                      const embedUrl = match ? `https://www.instagram.com/p/${match[1]}/embed/` : null;

                      return (
                        <div
                          key={url || idx}
                          className="flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-950"
                        >
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt={`Highlight #${idx + 1}`}
                              className="aspect-square w-full object-cover"
                              loading="lazy"
                            />
                          ) : embedUrl ? (
                            <iframe
                              src={embedUrl}
                              title={`Official Highlight #${idx + 1}`}
                              className="h-[420px] w-full border-0 bg-white dark:bg-neutral-950"
                              loading="lazy"
                              allowFullScreen
                            />
                          ) : null}
                          {url && (
                            <a
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center justify-between border-t border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700 transition hover:text-[#c6a15b] dark:border-neutral-800 dark:text-neutral-300"
                            >
                              <span>Highlight #{idx + 1}</span>
                              <span className="inline-flex items-center gap-1 text-[11px] text-[#c6a15b]">
                                Instagram <ExternalLink className="h-3 w-3" />
                              </span>
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </Card>
              )}
              </>
            )}
          </div>
        );
      })()}
    </div>
  );
}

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
              {formatEnumLabel(tournament.format)} • Max {tournament.capPerCollege} teams/college
            </span>
          </div>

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

        const tabs: Array<{ id: PublicTab; label: string }> = [
          { id: 'OVERVIEW', label: 'Overview' },
          ...(groups.length > 0 ? [{ id: 'GROUPS' as PublicTab, label: `Groups (${groups.length})` }] : []),
          ...(groups.length > 0 ? [{ id: 'STANDINGS' as PublicTab, label: 'Standings' }] : []),
          { id: 'BRACKETS', label: 'Brackets' },
          { id: 'TEAMS', label: `Teams (${tournament.entries?.length ?? 0})` },
          { id: 'MATCHES', label: `Matches (${activeMatches.length})` },
          { id: 'RESULTS', label: `Results (${completedMatches.length})` },
          { id: 'SPONSORS', label: `Sponsors (${tournament.sponsorApplications?.length ?? 0})` },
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
                <div className="flex flex-wrap gap-2">
                  {groups.map((grp) => (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => setActiveGroupId(grp.id)}
                      className={`rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                        activeGroup?.id === grp.id
                          ? 'gold-gradient text-black'
                          : 'border border-neutral-300 text-neutral-600 dark:border-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {grp.name}
                    </button>
                  ))}
                </div>
                {activeGroup && (
                  <div className="grid gap-6 lg:grid-cols-2">
                    <Card className="space-y-3">
                      <h3 className="font-display text-lg font-black uppercase text-[#c6a15b]">
                        {activeGroup.name} — Standings
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-neutral-200 text-[10px] font-bold uppercase text-neutral-500 dark:border-neutral-800">
                              <th className="py-2 pr-2">#</th>
                              <th className="py-2 pr-2">Team</th>
                              <th className="py-2 px-2 text-right">P</th>
                              <th className="py-2 px-2 text-right">W</th>
                              <th className="py-2 px-2 text-right">D</th>
                              <th className="py-2 px-2 text-right">L</th>
                              <th className="py-2 px-2 text-right">Diff</th>
                              <th className="py-2 pl-2 text-right">Pts</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                            {(activeGroup.teams || []).map((st: any, i: number) => (
                              <tr key={st.id} className={i < (activeGroup.qualifyCount ?? 2) ? 'bg-emerald-500/5' : ''}>
                                <td className="py-2 pr-2 font-bold">{st.rank || i + 1}</td>
                                <td className="py-2 pr-2 font-semibold">{st.team?.name}</td>
                                <td className="py-2 px-2 text-right">{st.played ?? 0}</td>
                                <td className="py-2 px-2 text-right">{st.wins ?? 0}</td>
                                <td className="py-2 px-2 text-right">{st.draws ?? 0}</td>
                                <td className="py-2 px-2 text-right">{st.losses ?? 0}</td>
                                <td className="py-2 px-2 text-right">{(st.scoreFor ?? 0) - (st.scoreAgainst ?? 0)}</td>
                                <td className="py-2 pl-2 text-right font-black text-[#c6a15b]">{st.points ?? 0}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </Card>
                    <Card className="space-y-3">
                      <h3 className="font-display text-lg font-black uppercase">
                        {activeGroup.name} — Fixtures
                      </h3>
                      <div className="space-y-2">
                        {(activeGroup.matches || []).map((m: any) => (
                          <div key={m.id} className="flex items-center justify-between rounded-lg border border-neutral-200 px-3 py-2 text-xs dark:border-neutral-800">
                            <div>
                              <span className="text-[10px] font-bold uppercase text-neutral-400 mr-2">{m.bracketSlot}</span>
                              <span className="font-semibold">{m.teamA?.name || 'TBD'}</span>
                              <span className="mx-1.5 text-neutral-400">vs</span>
                              <span className="font-semibold">{m.teamB?.name || 'TBD'}</span>
                            </div>
                            <div className="flex items-center gap-2 font-mono font-bold">
                              <span>{m.teamAScore} – {m.teamBScore}</span>
                              <Badge tone={statusTone(m.status)}>{formatEnumLabel(m.status)}</Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    </Card>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'STANDINGS' && (
              <div className="grid gap-6 lg:grid-cols-2">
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
                <KnockoutBracket matches={bracketMatches} />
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

            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold">
                    {activeTab === 'RESULTS'
                      ? 'Completed Match Results'
                      : activeTab === 'MATCHES'
                        ? 'Upcoming & Live Matches'
                        : activeStage
                          ? `${activeStage.name} — Matches`
                          : 'Matches & Bracket'}
                  </h2>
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
                    return (
                      <p className="text-sm text-neutral-600 dark:text-neutral-200">
                        No matches available in this view yet.
                      </p>
                    );
                  }
                  return (
                  <div className="space-y-3">
                    {list.map((m: any) => (
                      <div
                        key={m.id}
                        className="flex flex-col justify-between gap-2 rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-black sm:flex-row sm:items-center"
                      >
                        <div>
                          <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-300">
                            <span>{m.bracketSlot || `R${m.roundNumber}-M${m.matchNumber}`}</span>
                            <Badge tone={statusTone(m.status)}>{formatEnumLabel(m.status)}</Badge>
                          </div>
                          {m.participants?.length > 0 ? (
                            <div className="mt-1 text-xs font-semibold">
                              Multi-Team Lobby ({m.participants.length} squads)
                            </div>
                          ) : (
                            <>
                              <div className="mt-1 font-semibold">
                                {m.teamA?.name || 'TBD'} <span className="text-neutral-400">vs</span>{' '}
                                {m.teamB?.name || 'BYE'}
                              </div>
                              <div className="text-xs text-neutral-600 dark:text-neutral-300">
                                {m.teamA?.college?.name} vs {m.teamB?.college?.name || '—'}
                              </div>
                            </>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="text-xl font-bold tabular-nums">
                            {m.teamAScore} – {m.teamBScore}
                          </div>
                          {m.winnerTeam && (
                            <div className="text-xs text-emerald-500">
                              Winner: {m.winnerTeam.name}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  );
                })()}
              </Card>

              <Card className="space-y-3">
                <h2 className="text-lg font-semibold">
                  {activeStage ? `${activeStage.name} Teams` : 'Registered Teams'} (
                  {displayedTeams.length})
                </h2>
                {displayedTeams.length === 0 ? (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    No teams assigned to this stage yet.
                  </p>
                ) : (
                  <div className="space-y-2">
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
                )}
              </Card>
            </div>
              </>
            )}
          </div>
        );
      })()}
    </div>
  );
}

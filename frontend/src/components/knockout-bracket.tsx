'use client';

import React from 'react';
import { ArrowRight, CheckCircle2, Trophy } from 'lucide-react';
import { Badge, statusTone } from '@/components/ui/primitives';
import { formatEnumLabel } from '@/lib/format';

export interface BracketMatchItem {
  id: string;
  bracketType?: string | null;
  roundNumber: number;
  matchNumber: number;
  bracketSlot?: string | null;
  status: string;
  teamAScore?: number | null;
  teamBScore?: number | null;
  winnerTeamId?: string | null;
  teamA?: { id: string; name: string; logoUrl?: string | null } | null;
  teamB?: { id: string; name: string; logoUrl?: string | null } | null;
}

export interface BracketStageItem {
  id: string;
  order: number;
  name: string;
  stageType: string;
  status: string;
  qualifyCount?: number | null;
  teams?: Array<{
    id: string;
    seed?: number | null;
    status: string;
    team?: { id: string; name: string; logoUrl?: string | null } | null;
  }>;
}

function MatchCard({ m }: { m: BracketMatchItem }) {
  const teamAWon = Boolean(m.winnerTeamId && m.teamA?.id === m.winnerTeamId);
  const teamBWon = Boolean(m.winnerTeamId && m.teamB?.id === m.winnerTeamId);

  return (
    <div className="relative w-64 shrink-0 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-950">
      <div className="flex items-center justify-between border-b border-neutral-100 bg-neutral-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900">
        <span>{m.bracketSlot || `R${m.roundNumber} • M${m.matchNumber}`}</span>
        <Badge tone={statusTone(m.status)}>{formatEnumLabel(m.status)}</Badge>
      </div>
      <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
        {[
          { team: m.teamA, score: m.teamAScore, won: teamAWon },
          { team: m.teamB, score: m.teamBScore, won: teamBWon },
        ].map((slot, idx) => (
          <div
            key={idx}
            className={`flex items-center justify-between gap-2 px-3 py-2 text-xs ${
              slot.won
                ? 'bg-[#c6a15b]/12 font-bold text-[#c6a15b]'
                : !slot.team
                  ? 'text-neutral-400 italic'
                  : ''
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              {slot.team?.logoUrl ? (
                <img
                  src={slot.team.logoUrl}
                  alt={slot.team.name}
                  className="h-5 w-5 shrink-0 rounded object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-neutral-200 text-[9px] font-black text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                  {slot.team?.name ? slot.team.name.slice(0, 2).toUpperCase() : 'TB'}
                </div>
              )}
              <span className="truncate">{slot.team?.name || 'TBD'}</span>
            </div>
            <span className="font-mono text-xs font-black tabular-nums">
              {slot.score !== null && slot.score !== undefined ? slot.score : '-'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function BracketSection({
  title,
  matches,
  isFinalSection = false,
  championName,
}: {
  title: string;
  matches: BracketMatchItem[];
  isFinalSection?: boolean;
  championName?: string | null;
}) {
  if (matches.length === 0) return null;

  const roundsMap = new Map<number, BracketMatchItem[]>();
  for (const m of matches) {
    const arr = roundsMap.get(m.roundNumber) || [];
    arr.push(m);
    roundsMap.set(m.roundNumber, arr);
  }
  const rounds = Array.from(roundsMap.entries()).sort((a, b) => a[0] - b[0]);
  const maxRound = rounds.length > 0 ? rounds[rounds.length - 1][0] : 1;

  // Determine the final match winner if available
  const finalRoundMatches = rounds[rounds.length - 1]?.[1] || [];
  const finalMatch = finalRoundMatches[0];
  const resolvedChampion =
    championName ||
    (finalMatch?.winnerTeamId
      ? finalMatch.teamA?.id === finalMatch.winnerTeamId
        ? finalMatch.teamA?.name
        : finalMatch.teamB?.name
      : null);

  function roundLabel(roundNum: number) {
    if (isFinalSection) return title;
    const diff = maxRound - roundNum;
    if (diff === 0) return 'Final';
    if (diff === 1) return 'Semifinals';
    if (diff === 2) return 'Quarterfinals';
    return `Round ${roundNum}`;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#c6a15b]">
        <Trophy className="h-4 w-4" />
        <span>{title}</span>
      </div>
      <div className="overflow-x-auto pb-2">
        <div className="inline-flex min-w-full items-stretch gap-4">
          {rounds.map(([roundNum, roundMatches], roundIdx) => (
            <React.Fragment key={roundNum}>
              <div className="flex flex-col justify-around gap-4">
                <div className="text-center text-[11px] font-bold uppercase tracking-widest text-neutral-500">
                  {roundLabel(roundNum)}
                </div>
                <div className="flex flex-1 flex-col justify-around gap-4">
                  {roundMatches
                    .sort((a, b) => a.matchNumber - b.matchNumber)
                    .map((m) => (
                      <MatchCard key={m.id} m={m} />
                    ))}
                </div>
              </div>
              {roundIdx < rounds.length - 1 && (
                <div className="flex items-center justify-center px-1 text-neutral-400 dark:text-neutral-600">
                  <ArrowRight className="h-5 w-5" />
                </div>
              )}
            </React.Fragment>
          ))}

          {/* Champion / Next Stage Slot */}
          <div className="flex items-center justify-center px-1 text-neutral-400 dark:text-neutral-600">
            <ArrowRight className="h-5 w-5" />
          </div>
          <div className="flex flex-col justify-center gap-4">
            <div className="text-center text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
              Champion
            </div>
            <div className="flex flex-1 items-center">
              <div
                className={`flex w-52 items-center gap-3 rounded-xl border px-4 py-3.5 shadow-sm ${
                  resolvedChampion
                    ? 'border-[#c6a15b]/60 bg-[#c6a15b]/10 text-[#c6a15b]'
                    : 'border-dashed border-neutral-300 bg-neutral-50 text-neutral-400 dark:border-neutral-800 dark:bg-neutral-950'
                }`}
              >
                <Trophy className="h-5 w-5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                    Winner
                  </div>
                  <div className="truncate font-display text-base font-black uppercase">
                    {resolvedChampion || 'TBD'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function KnockoutBracket({
  matches,
  stages = [],
  championName,
}: {
  matches: BracketMatchItem[];
  stages?: BracketStageItem[];
  championName?: string | null;
}) {
  const winners = (matches || []).filter(
    (m) => !m.bracketType || m.bracketType === 'WINNERS' || m.bracketType === 'SINGLE_ELIMINATION'
  );
  const losers = (matches || []).filter((m) => m.bracketType === 'LOSERS');
  const grandFinals = (matches || []).filter(
    (m) => m.bracketType === 'GRAND_FINAL' || m.bracketType === 'THIRD_PLACE'
  );

  return (
    <div className="space-y-8">
      {/* Stage-by-Stage Progression Flow */}
      {stages.length > 0 && (
        <div className="space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-widest text-neutral-500">
            Stage Progression
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {stages
              .slice()
              .sort((a, b) => a.order - b.order)
              .map((st, idx) => {
                const qualified = (st.teams || []).filter((t) => t.status === 'QUALIFIED');
                return (
                  <React.Fragment key={st.id}>
                    <div className="min-w-[210px] flex-1 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-neutral-900/60">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#c6a15b]">
                          Stage {st.order}
                        </span>
                        <Badge tone={statusTone(st.status)}>{formatEnumLabel(st.status)}</Badge>
                      </div>
                      <div className="mt-1 font-display text-base font-black uppercase">
                        {st.name}
                      </div>
                      <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                        {st.teams?.length ?? 0} Teams
                        {st.qualifyCount ? ` • Top ${st.qualifyCount} Advance` : ''}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {qualified.length > 0 ? (
                          qualified.map((q) => (
                            <span
                              key={q.id}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-500"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              {q.team?.name}
                            </span>
                          ))
                        ) : (
                          <span className="rounded-md border border-dashed border-neutral-300 px-2 py-0.5 text-[11px] font-semibold italic text-neutral-400 dark:border-neutral-700">
                            Next Stage: TBD
                          </span>
                        )}
                      </div>
                    </div>
                    {idx < stages.length - 1 && (
                      <ArrowRight className="hidden h-5 w-5 shrink-0 text-neutral-400 md:block" />
                    )}
                  </React.Fragment>
                );
              })}
          </div>
        </div>
      )}

      {(!matches || matches.length === 0) ? (
        <div className="rounded-xl border border-dashed border-neutral-300 p-8 text-center text-xs text-neutral-500 dark:border-neutral-800">
          Knockout bracket has not been seeded yet.
        </div>
      ) : (
        <>
          <BracketSection
            title={losers.length > 0 ? 'Winners Bracket' : 'Knockout Bracket'}
            matches={winners}
            championName={losers.length === 0 && grandFinals.length === 0 ? championName : null}
          />
          <BracketSection title="Losers Bracket" matches={losers} />
          <BracketSection
            title="Finals & Placement"
            matches={grandFinals}
            isFinalSection
            championName={championName}
          />
        </>
      )}
    </div>
  );
}

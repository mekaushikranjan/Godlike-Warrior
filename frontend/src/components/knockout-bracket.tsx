'use client';

import React from 'react';
import { Trophy } from 'lucide-react';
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

function MatchCard({ m }: { m: BracketMatchItem }) {
  const teamAWon = m.winnerTeamId && m.teamA?.id === m.winnerTeamId;
  const teamBWon = m.winnerTeamId && m.teamB?.id === m.winnerTeamId;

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
              slot.won ? 'bg-[#c6a15b]/10 font-bold text-[#c6a15b]' : ''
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
            <span className="font-mono text-xs font-black">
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
}: {
  title: string;
  matches: BracketMatchItem[];
  isFinalSection?: boolean;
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
        <div className="inline-flex min-w-full gap-6">
          {rounds.map(([roundNum, roundMatches]) => (
            <div key={roundNum} className="flex flex-col justify-around gap-4">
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
          ))}
        </div>
      </div>
    </div>
  );
}

export function KnockoutBracket({ matches }: { matches: BracketMatchItem[] }) {
  if (!matches || matches.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-300 p-8 text-center text-xs text-neutral-500 dark:border-neutral-800">
        Knockout bracket has not been seeded yet.
      </div>
    );
  }

  const winners = matches.filter((m) => !m.bracketType || m.bracketType === 'WINNERS' || m.bracketType === 'SINGLE_ELIMINATION');
  const losers = matches.filter((m) => m.bracketType === 'LOSERS');
  const grandFinals = matches.filter((m) => m.bracketType === 'GRAND_FINAL' || m.bracketType === 'THIRD_PLACE');

  return (
    <div className="space-y-8">
      <BracketSection title={losers.length > 0 ? 'Winners Bracket' : 'Knockout Bracket'} matches={winners} />
      <BracketSection title="Losers Bracket" matches={losers} />
      <BracketSection title="Finals & Placement" matches={grandFinals} isFinalSection />
    </div>
  );
}

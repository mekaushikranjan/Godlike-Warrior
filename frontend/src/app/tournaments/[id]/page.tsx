'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { io, type Socket } from 'socket.io-client';
import { Radio, MapPin, CalendarDays, Users } from 'lucide-react';
import { apiFetch, getRuntimeConfig } from '@/lib/api';
import { formatDateRange, formatEnumLabel } from '@/lib/format';
import { Badge, Card, statusTone } from '@/components/ui/primitives';
import { getTournamentBanner } from '@/components/tournament-card';

export default function TournamentDetailPage() {
  const params = useParams<{ id: string }>();
  const [tournament, setTournament] = useState<any>(null);
  const [liveConnected, setLiveConnected] = useState(false);

  const load = useCallback(() => {
    apiFetch<{ tournament: any }>(`/public/tournaments/${params.id}`).then((d) =>
      setTournament(d.tournament)
    );
  }, [params.id]);

  useEffect(() => {
    load();
    let socket: Socket | null = null;
    let active = true;

    getRuntimeConfig().then(({ wsUrl }) => {
      if (!active || !wsUrl) return;
      socket = io(wsUrl, { transports: ['websocket', 'polling'] });
      socket.on('connect', () => {
        setLiveConnected(true);
        socket?.emit('join:tournament', params.id);
      });
      socket.on('bracket:update', () => {
        load();
      });
    });

    return () => {
      active = false;
      socket?.disconnect();
    };
  }, [params.id, load]);

  if (!tournament) {
    return (
      <div className="mx-auto max-w-6xl p-8 text-sm text-neutral-600 dark:text-neutral-200">
        Loading tournament...
      </div>
    );
  }

  const banner = getTournamentBanner(tournament.level, tournament.bannerUrl);

  return (
    <div className="pb-16">
      {/* Tournament Hero Banner */}
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black px-6 py-14 text-white">
        <img
          src={banner}
          alt={tournament.name}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/50" />

        <div className="relative z-10 mx-auto max-w-6xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#f3d383]">
              {tournament.game?.logoUrl && (
                <img
                  src={tournament.game.logoUrl}
                  alt={tournament.game.name}
                  className="h-6 w-6 rounded-md object-cover ring-1 ring-[#c6a15b]/40"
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
        </div>
      </section>

      <div className="mx-auto mt-8 grid max-w-6xl gap-6 px-4 lg:grid-cols-3">
        <Card className="lg:col-span-2 space-y-4">
          <h2 className="text-lg font-semibold">Matches &amp; Bracket</h2>
          {tournament.matches?.length === 0 ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-200">
              Bracket matches have not been seeded yet.
            </p>
          ) : (
            <div className="space-y-3">
              {tournament.matches.map((m: any) => (
                <div
                  key={m.id}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-black sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-300">
                      <span>{m.bracketSlot || `R${m.roundNumber}-M${m.matchNumber}`}</span>
                      <Badge tone={statusTone(m.status)}>{formatEnumLabel(m.status)}</Badge>
                    </div>
                    <div className="mt-1 font-semibold">
                      {m.teamA?.name || 'TBD'} <span className="text-neutral-400">vs</span>{' '}
                      {m.teamB?.name || 'BYE'}
                    </div>
                    <div className="text-xs text-neutral-600 dark:text-neutral-300">
                      {m.teamA?.college?.name} vs {m.teamB?.college?.name || '—'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-bold tabular-nums">
                      {m.teamAScore} – {m.teamBScore}
                    </div>
                    {m.winnerTeam && (
                      <div className="text-xs text-emerald-500">Winner: {m.winnerTeam.name}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <h2 className="text-lg font-semibold">
            Registered Teams ({tournament.entries?.length ?? 0})
          </h2>
          <div className="space-y-2">
            {(tournament.entries || []).map((e: any) => (
              <div
                key={e.id}
                className="flex items-center justify-between rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm dark:border-neutral-800 dark:bg-black"
              >
                <div>
                  <div className="font-medium">{e.team?.name}</div>
                  <div className="text-xs text-neutral-600 dark:text-neutral-300">
                    {e.college?.name}
                  </div>
                </div>
                {e.seed && <Badge tone="neutral">Seed #{e.seed}</Badge>}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

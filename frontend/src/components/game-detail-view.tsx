'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Gamepad2,
  History,
  MapPin,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import { formatDateRange, formatEnumLabel } from '@/lib/format';
import { Badge, Card, statusTone } from '@/components/ui/primitives';
import { TournamentCard } from '@/components/tournament-card';

export function GameDetailView({
  game,
  activeTournaments,
  previousTournaments,
}: {
  game: any;
  activeTournaments: any[];
  previousTournaments: any[];
}) {
  const allTournaments = useMemo(
    () => [...activeTournaments, ...previousTournaments],
    [activeTournaments, previousTournaments]
  );

  const years = useMemo(() => {
    const set = new Set<string>();
    allTournaments.forEach((t) => {
      if (t.startDate) set.add(String(new Date(t.startDate).getFullYear()));
    });
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [allTournaments]);

  const [selectedYear, setSelectedYear] = useState<string>('ALL');

  const filteredActive = useMemo(
    () =>
      selectedYear === 'ALL'
        ? activeTournaments
        : activeTournaments.filter(
            (t) => String(new Date(t.startDate).getFullYear()) === selectedYear
          ),
    [activeTournaments, selectedYear]
  );

  const filteredPrevious = useMemo(
    () =>
      selectedYear === 'ALL'
        ? previousTournaments
        : previousTournaments.filter(
            (t) => String(new Date(t.startDate).getFullYear()) === selectedYear
          ),
    [previousTournaments, selectedYear]
  );

  const roles: string[] = Array.isArray(game.inGameRoles) ? game.inGameRoles : [];
  const statFields: string[] = Array.isArray(game.statFields) ? game.statFields : [];
  const formats: string[] = Array.isArray(game.formats) ? game.formats : [];
  const mapsAndModes: string[] = Array.isArray(game.mapsAndModes) ? game.mapsAndModes : [];

  const latestChampion = previousTournaments.find((t) => t.matches?.[0]?.winnerTeam)?.matches?.[0]
    ?.winnerTeam?.name;

  return (
    <div className="pb-24">
      {/* Top Wide Atmospheric Banner */}
      <section className="relative h-[300px] w-full overflow-hidden bg-black text-white sm:h-[340px]">
        <img
          src={game.bannerUrl || '/images/hero-banner.jpg'}
          alt={game.name}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/45 to-black/65" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/35" />

        <div className="relative z-10 mx-auto flex h-full max-w-6xl items-start justify-between px-4 pt-6 sm:px-6 sm:pt-8">
          <Link
            href="/games"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/60 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-neutral-200 backdrop-blur-sm transition hover:border-[#c6a15b] hover:text-[#f3d383]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Games
          </Link>

          {/* Top-Right Select Year Widget */}
          <div className="flex items-center gap-2.5 rounded-xl border border-neutral-200/80 bg-white px-3.5 py-2 text-neutral-900 shadow-lg dark:border-neutral-800 dark:bg-black dark:text-white">
            <div className="text-left">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Select Year
              </div>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                aria-label="Filter tournaments by year"
                className="bg-transparent text-xs font-bold focus:outline-none dark:bg-black dark:text-white cursor-pointer"
              >
                <option value="ALL">All Seasons</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <History className="h-4 w-4 text-[#c6a15b]" />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Overlapping Floating Editorial Card */}
        <div className="relative z-20 -mt-20 rounded-3xl border border-neutral-200 bg-white p-7 shadow-xl dark:border-neutral-800 dark:bg-black sm:p-10">
          <div className="flex flex-wrap items-center gap-4">
            {game.logoUrl ? (
              <img
                src={game.logoUrl}
                alt={game.name}
                className="h-14 w-14 shrink-0 rounded-xl border border-neutral-200 bg-neutral-950 p-1.5 object-contain dark:border-neutral-800"
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-black font-display text-xl font-black text-[#f3d383]">
                {game.shortCode}
              </div>
            )}
            <div>
              <h1 className="font-display text-4xl font-black uppercase tracking-tight text-neutral-950 dark:text-white sm:text-5xl">
                {game.name}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                <span>
                  {game.teamSize}v{game.teamSize}
                  {game.substitutesCount > 0 ? ` (+${game.substitutesCount} sub)` : ''}
                </span>
                <span aria-hidden="true">•</span>
                <span>{formats.map(formatEnumLabel).join(' / ') || 'Single Elimination'}</span>
              </div>
            </div>
          </div>

          <p className="mt-5 max-w-4xl text-sm leading-relaxed text-neutral-700 dark:text-neutral-300 sm:text-base">
            {game.name} on the <strong>GodLike Warriors</strong> circuit brings verified campus
            competitors and regional squads into structured{' '}
            {formats.map(formatEnumLabel).join(', ') || 'elimination'} brackets.
            {latestChampion
              ? ` Reigning champion ${latestChampion} set the pace in the latest completed ${game.name} showdown.`
              : ` Verified teams advance from campus qualifiers through city and state brackets toward the National Finals.`}
          </p>
        </div>

        {/* 2-Column Editorial Spotlight (Text Left / Visual Card Right) */}
        <section className="mt-12 grid items-center gap-10 lg:grid-cols-2">
          <div className="space-y-5">
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
                Competitive Circuit
              </span>
              <h2 className="font-display text-3xl font-black uppercase leading-tight tracking-tight text-neutral-950 dark:text-white sm:text-4xl">
                {game.name} Returns For Season 2027–28
              </h2>
            </div>

            <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
              Built for open merit-based competition, {game.name} tournaments enforce verified
              player identities, locked in-game UIDs, proof-backed score submissions, and
              dedicated captain controls across every stage.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/tournaments"
                className="inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-5 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-neutral-800 dark:bg-[#c6a15b] dark:text-black dark:hover:bg-[#d4af69]"
              >
                <span>Explore Brackets</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <a
                href="#previous-tournaments"
                className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 px-5 py-3 text-xs font-bold uppercase tracking-wider text-neutral-900 transition hover:border-[#c6a15b] dark:border-neutral-800 dark:text-white"
              >
                Past Results
              </a>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-neutral-200 bg-black shadow-xl dark:border-neutral-800">
            <img
              src="/images/about-stage-team.jpg"
              alt={`${game.name} GodLike Warriors Stage`}
              className="aspect-[16/10] w-full object-cover opacity-80"
            />
            <div className="absolute inset-0 bg-gradient-to-tr from-black/85 via-black/25 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-[#f3d383]">
                  GodLike Warriors Circuit
                </div>
                <div className="font-display text-3xl font-black uppercase text-white">
                  {game.name} • {game.shortCode}
                </div>
              </div>
              {game.logoUrl && (
                <img
                  src={game.logoUrl}
                  alt={game.name}
                  className="h-12 w-12 rounded-xl border border-white/20 bg-black/80 p-1.5 object-contain backdrop-blur-sm"
                />
              )}
            </div>
          </div>
        </section>

        {/* Specs Strip */}
        <section className="mt-14 grid gap-5 md:grid-cols-3">
          <Card className="space-y-3 p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#c6a15b]">
              <Gamepad2 className="h-4 w-4" />
              In-Game Roles
            </div>
            {roles.length === 0 ? (
              <p className="text-xs text-neutral-500">Standard lineup roles.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {roles.map((r) => (
                  <Badge key={r} tone="neutral">
                    {r}
                  </Badge>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3 p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#c6a15b]">
              <Trophy className="h-4 w-4" />
              Competition Formats
            </div>
            {formats.length === 0 ? (
              <p className="text-xs text-neutral-500">Single Elimination</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {formats.map((f) => (
                  <Badge key={f} tone="neutral">
                    {formatEnumLabel(f)}
                  </Badge>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3 p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#c6a15b]">
              <ShieldCheck className="h-4 w-4" />
              Tracked Match Stats
            </div>
            {statFields.length === 0 ? (
              <p className="text-xs text-neutral-500">Match score &amp; win verification.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {statFields.map((s) => (
                  <Badge key={s} tone="neutral">
                    {s}
                  </Badge>
                ))}
              </div>
            )}
          </Card>
        </section>

        {(mapsAndModes.length > 0 || game.rulesMarkdown) && (
          <Card className="mt-6 space-y-3 p-6">
            <h3 className="font-display text-xl font-black uppercase">Maps, Modes &amp; Rules</h3>
            {mapsAndModes.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {mapsAndModes.map((m) => (
                  <Badge key={m} tone="gold">
                    {m}
                  </Badge>
                ))}
              </div>
            )}
            {game.rulesMarkdown && (
              <p className="whitespace-pre-line text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                {game.rulesMarkdown}
              </p>
            )}
          </Card>
        )}

        {/* Active & Upcoming Tournaments */}
        <section className="mt-14 space-y-5">
          <div className="flex items-end justify-between gap-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
                Open &amp; Upcoming
              </span>
              <h2 className="font-display text-3xl font-black uppercase tracking-tight">
                Active {game.name} Tournaments
              </h2>
            </div>
            <span className="text-xs font-semibold text-neutral-500">
              {filteredActive.length} event{filteredActive.length === 1 ? '' : 's'}
            </span>
          </div>

          {filteredActive.length === 0 ? (
            <Card className="p-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
              No active or upcoming {game.name} tournaments for the selected season.
            </Card>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredActive.map((t: any) => (
                <TournamentCard key={t.id} tournament={t} />
              ))}
            </div>
          )}
        </section>

        {/* Previous Tournaments Archive */}
        <section id="previous-tournaments" className="mt-14 space-y-5">
          <div className="flex items-end justify-between gap-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
                Archive &amp; Past Champions
              </span>
              <h2 className="font-display text-3xl font-black uppercase tracking-tight">
                Previous {game.name} Tournaments
              </h2>
            </div>
            <span className="text-xs font-semibold text-neutral-500">
              {filteredPrevious.length} completed
            </span>
          </div>

          {filteredPrevious.length === 0 ? (
            <Card className="p-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
              No completed {game.name} tournaments recorded yet for the selected year.
            </Card>
          ) : (
            <div className="space-y-4">
              {filteredPrevious.map((t: any) => {
                const latestMatch = t.matches?.[0];
                return (
                  <Card key={t.id} className="space-y-4 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/tournaments/${t.id}`}
                            className="font-display text-2xl font-black uppercase hover:text-amber-700 dark:hover:text-[#f3d383]"
                          >
                            {t.name}
                          </Link>
                          <Badge tone="gold">{formatEnumLabel(t.level)}</Badge>
                          <Badge tone={statusTone(t.status)}>{formatEnumLabel(t.status)}</Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-500 dark:text-neutral-400">
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarDays className="h-3.5 w-3.5 text-[#c6a15b]" />
                            {formatDateRange(t.startDate, t.endDate)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-[#c6a15b]" />
                            {formatEnumLabel(t.venueOrOnline)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5 text-[#c6a15b]" />
                            {t._count?.entries ?? 0} Teams • {formatEnumLabel(t.format)}
                          </span>
                        </div>
                      </div>

                      <Link
                        href={`/tournaments/${t.id}`}
                        className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-bold uppercase tracking-wider transition hover:border-[#c6a15b] dark:border-neutral-800"
                      >
                        Full Bracket →
                      </Link>
                    </div>

                    {latestMatch && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-2.5 text-xs dark:border-neutral-800 dark:bg-neutral-950">
                        <span className="font-semibold text-neutral-700 dark:text-neutral-200">
                          Final Score: {latestMatch.teamA?.name || 'TBD'} (
                          {latestMatch.teamAScore ?? 0}) vs {latestMatch.teamB?.name || 'TBD'} (
                          {latestMatch.teamBScore ?? 0})
                        </span>
                        {latestMatch.winnerTeam && (
                          <Badge tone="success">Champion: {latestMatch.winnerTeam.name}</Badge>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

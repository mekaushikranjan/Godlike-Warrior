'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Trophy, Search } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Card } from '@/components/ui/primitives';
import { CardGridSkeleton } from '@/components/ui/skeleton';
import { TournamentCard } from '@/components/tournament-card';

const LEVEL_FILTERS = [
  { value: '', label: 'All Levels' },
  { value: 'CAMPUS', label: 'Campus' },
  { value: 'COLLEGE', label: 'College' },
  { value: 'CITY', label: 'City' },
  { value: 'STATE', label: 'State' },
  { value: 'NATIONAL', label: 'National' },
];

export default function TournamentsPage() {
  const [allTournaments, setAllTournaments] = useState<any[]>([]);
  const [games, setGames] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [level, setLevel] = useState('');
  const [gameId, setGameId] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      apiFetch<{ tournaments: any[] }>('/public/tournaments'),
      apiFetch<{ games: any[] }>('/games'),
    ])
      .then(([tRes, gRes]) => {
        if (!active) return;
        setAllTournaments(tRes.tournaments || []);
        setGames(gRes.games || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTournaments
      .filter((t) => {
        if (level && t.level !== level) return false;
        if (gameId && t.gameId !== gameId) return false;
        if (q) {
          const hay = `${t.name} ${t.venueOrOnline || ''} ${t.city || ''} ${t.state || ''} ${t.game?.name || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.startDate || b.createdAt).getTime() -
          new Date(a.startDate || a.createdAt).getTime()
      );
  }, [allTournaments, level, gameId, search]);

  const gridColsClass =
    filtered.length === 4 || filtered.length === 2
      ? 'md:grid-cols-2'
      : 'md:grid-cols-2 lg:grid-cols-3';

  return (
    <div className="pb-16">
      {/* Stage Banner Background Header */}
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black px-6 py-16 text-white">
        <img
          src="/images/banners/arena-crimson.jpg"
          alt="Godlike Warriors Tournaments Arena"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-50" loading="lazy" decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/65 to-black/45" />

        <div className="relative z-10 mx-auto max-w-6xl space-y-3">
          <span className="text-xs font-bold uppercase tracking-widest text-[#f3d383]">
            Godlike Warriors Circuit
          </span>
          <h1 className="font-display text-5xl font-black italic uppercase tracking-tight flex items-center gap-3 sm:text-6xl">
            <Trophy className="h-9 w-9 text-[#c6a15b]" />
            Tournaments
          </h1>
          <p className="max-w-2xl text-sm text-neutral-200">
            Explore active and upcoming Campus, College, City, State, and National tournaments across India.
          </p>
        </div>
      </section>

      <div className="mx-auto mt-8 max-w-6xl space-y-6 px-4">
        {/* Clean Interactive Filter Bar */}
        <Card className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            {/* Level Pills */}
            <div className="flex flex-wrap gap-2">
              {LEVEL_FILTERS.map((item) => {
                const active = level === item.value;
                return (
                  <button
                    key={item.value || 'ALL'}
                    type="button"
                    onClick={() => setLevel(item.value)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#c6a15b] text-black shadow-sm'
                        : 'border border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-[#c6a15b] dark:border-neutral-800 dark:bg-black dark:text-neutral-200'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Search + Game Filter */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Search tournament or city..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2 pl-9 pr-3 text-xs text-neutral-950 placeholder:text-neutral-400 focus:border-[#c6a15b] focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:focus:bg-neutral-950 sm:w-56"
                />
              </div>

              <select
                value={gameId}
                onChange={(e) => setGameId(e.target.value)}
                aria-label="Filter by game"
                className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-900 focus:border-[#c6a15b] focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white"
              >
                <option value="">All Games</option>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Card>

        {loading ? (
          <CardGridSkeleton cards={6} withHero={false} />
        ) : filtered.length === 0 ? (
          <Card className="py-12 text-center space-y-3">
            <p className="text-sm font-medium text-neutral-700 dark:text-neutral-200">
              {allTournaments.length === 0
                ? 'No tournaments have been published yet. Check back soon.'
                : 'No tournaments match the selected filters.'}
            </p>
            {(level || gameId || search) && (
              <button
                type="button"
                onClick={() => {
                  setLevel('');
                  setGameId('');
                  setSearch('');
                }}
                className="rounded-lg bg-[#c6a15b] px-4 py-2 text-xs font-bold uppercase tracking-wider text-black cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </Card>
        ) : (
          <div className={`grid gap-6 ${gridColsClass}`}>
            {filtered.map((t) => (
              <TournamentCard key={t.id} tournament={t} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

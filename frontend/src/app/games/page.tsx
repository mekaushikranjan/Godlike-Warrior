import Link from 'next/link';
import { ArrowRight, Gamepad2 } from 'lucide-react';
import { API_BASE } from '@/lib/api';
import { formatEnumLabel } from '@/lib/format';
import { Badge, Card } from '@/components/ui/primitives';

export const dynamic = 'force-dynamic';

async function getGames() {
  try {
    if (!API_BASE) return [];
    const res = await fetch(`${API_BASE}/public/overview`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return data?.games || [];
  } catch {
    return [];
  }
}

export default async function GamesIndexPage() {
  const games: any[] = await getGames();

  return (
    <div className="pb-20">
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black px-6 py-14 text-white">
        <img
          src="/images/hero-banner.jpg"
          alt="Official Games"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-50" loading="lazy" decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/65 to-black/40" />

        <div className="relative z-10 mx-auto max-w-6xl space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest text-[#f3d383]">
            Competitive Titles
          </p>
          <h1 className="font-display text-4xl font-black italic uppercase tracking-tight sm:text-5xl">
            Official Games
          </h1>
          <p className="max-w-2xl text-sm text-neutral-300">
            Explore game formats, squad requirements, in-game roles, and tournament history across
            every active title on GodLike Warriors.
          </p>
        </div>
      </section>

      <div className="mx-auto mt-10 max-w-6xl px-4">
        {games.length === 0 ? (
          <Card className="p-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
            No active games configured yet.
          </Card>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((g) => {
              const roles: string[] = Array.isArray(g.inGameRoles) ? g.inGameRoles : [];
              const formats: string[] = Array.isArray(g.formats) ? g.formats : [];
              return (
                <Link key={g.id} href={`/games/${g.slug}`} className="group">
                  <Card className="flex h-full flex-col justify-between gap-5 p-6 transition group-hover:border-[#c6a15b]">
                    <div className="space-y-4">
                      <div className="flex items-center gap-4">
                        {g.logoUrl ? (
                          <img
                            src={g.logoUrl}
                            alt={g.name}
                            className="h-16 w-16 shrink-0 rounded-xl border border-neutral-200 bg-neutral-950 p-1.5 object-contain dark:border-neutral-800" loading="lazy" decoding="async"
                          />
                        ) : (
                          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-black font-display text-xl font-black text-[#f3d383]">
                            {g.shortCode}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h2 className="truncate font-display text-2xl font-black uppercase">
                              {g.name}
                            </h2>
                            <Badge tone="gold">{g.shortCode}</Badge>
                          </div>
                          <p className="text-xs text-neutral-500 dark:text-neutral-400">
                            {g.teamSize}v{g.teamSize}
                            {g.substitutesCount > 0 ? ` (+${g.substitutesCount} sub)` : ''}
                          </p>
                        </div>
                      </div>

                      {formats.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {formats.map((f) => (
                            <Badge key={f} tone="neutral">
                              {formatEnumLabel(f)}
                            </Badge>
                          ))}
                        </div>
                      )}

                      {roles.length > 0 && (
                        <p className="text-xs text-neutral-600 dark:text-neutral-300">
                          <span className="font-semibold">Roles:</span> {roles.join(', ')}
                        </p>
                      )}
                    </div>

                    <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-[#f3d383]">
                      <Gamepad2 className="h-3.5 w-3.5" />
                      <span>View Game &amp; Past Tournaments</span>
                      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

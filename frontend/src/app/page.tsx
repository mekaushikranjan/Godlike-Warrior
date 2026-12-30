import Link from 'next/link';
import { ArrowDown, ArrowRight, Gamepad2, Trophy } from 'lucide-react';
import { API_BASE } from '@/lib/api';
import { Card } from '@/components/ui/primitives';
import { SubscribeBanner } from '@/components/subscribe-banner';
import { TournamentCard } from '@/components/tournament-card';
import {
  CollegeDirectorySection,
  type PublicCollegeItem,
} from '@/components/college-directory-section';

export const revalidate = 30;

async function getOverview() {
  try {
    if (!API_BASE) return null;
    const res = await fetch(`${API_BASE}/public/overview`, { next: { revalidate: 30 } });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

async function getColleges(): Promise<PublicCollegeItem[]> {
  try {
    if (!API_BASE) return [];
    const res = await fetch(`${API_BASE}/public/colleges`, { next: { revalidate: 30 } });
    if (!res.ok) return [];
    const data = await res.json();
    return data?.colleges || [];
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const [data, colleges] = await Promise.all([getOverview(), getColleges()]);
  const games: any[] = data?.games || [];
  const tournaments: any[] = (data?.tournaments || []).slice(0, 6);
  const gridColsClass =
    tournaments.length === 4 || tournaments.length === 2
      ? 'md:grid-cols-2'
      : 'md:grid-cols-2 lg:grid-cols-3';

  return (
    <div className="pb-16">
      {/* Full-Bleed Hero */}
      <section className="relative flex min-h-[78vh] w-full items-center justify-center overflow-hidden bg-black px-6 py-20 text-center text-white">
        <img
          src="/images/hero-bg.jpg"
          alt="Godlike Warriors Arena"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-100 brightness-110" decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/55" />

        <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center space-y-6">
          <span className="rounded-md bg-[#c6a15b] px-4 py-1 text-xs font-bold uppercase tracking-widest text-black shadow">
            {data?.activeSeason?.name || "INDIA'S OFFICIAL ESPORTS CIRCUIT"}
          </span>

          <h1 className="font-display text-5xl font-black italic uppercase leading-none tracking-tight drop-shadow-2xl sm:text-7xl md:text-8xl md:whitespace-nowrap">
            <span className="text-white">GODLIKE </span>
            <span className="text-logo-gold pr-2">WARRIORS</span>
          </h1>

          <p className="max-w-2xl text-sm font-bold uppercase tracking-wider text-neutral-100 sm:text-base">
            JOIN INDIA&apos;S PREMIER MULTI-LEVEL ESPORTS CHAMPIONSHIP — FROM CAMPUS QUALIFIERS TO NATIONAL FINALS.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <a
              href="#more-info"
              className="group inline-flex items-center gap-4 rounded-full border border-white/15 bg-white/15 py-2 pl-6 pr-2 text-xs font-bold uppercase tracking-[0.16em] text-white backdrop-blur-md transition hover:bg-white/25"
            >
              <span>SCROLL FOR MORE INFO</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 transition group-hover:translate-y-0.5 group-hover:bg-white/25">
                <ArrowDown className="h-4 w-4" />
              </span>
            </a>
            <Link
              href="/tournaments"
              className="gold-gradient inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-xs font-bold uppercase tracking-widest text-white shadow-lg transition"
            >
              VIEW TOURNAMENTS
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Floating Newsletter / Updates Bar */}
      <SubscribeBanner />

      {/* Main Content Canvas */}
      <div id="more-info" className="mx-auto mt-14 max-w-6xl space-y-14 px-4">
        {/* Competition Pathway */}
        <section className="space-y-5">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
                Road to Nationals
              </span>
              <h2 className="font-display text-3xl font-extrabold uppercase tracking-tight text-neutral-950 dark:text-white">
                Four-Stage Championship Pathway
              </h2>
            </div>
            <Link
              href="/about"
              className="text-xs font-bold uppercase tracking-wider text-amber-700 hover:underline dark:text-[#e0b86b]"
            >
              About Godlike Warriors →
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: '01',
                title: 'Campus Qualifiers',
                desc: 'Verified students compete inside their college across approved titles.',
              },
              {
                step: '02',
                title: 'City Championships',
                desc: 'Top campus rosters clash for city supremacy online or at regional LANs.',
              },
              {
                step: '03',
                title: 'State Championship',
                desc: 'City champions battle to crown the official state champion.',
              },
              {
                step: '04',
                title: 'National Finals',
                desc: 'State champions meet on the national main stage for the ultimate trophy.',
              },
            ].map((stage) => (
              <Card key={stage.step} className="space-y-2">
                <div className="font-display text-3xl font-black italic text-[#c6a15b]">
                  {stage.step}
                </div>
                <h3 className="font-bold uppercase tracking-tight text-neutral-950 dark:text-white">
                  {stage.title}
                </h3>
                <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-200">
                  {stage.desc}
                </p>
              </Card>
            ))}
          </div>
        </section>

        {/* Official Games Section */}
        <section className="min-w-0 space-y-5 overflow-hidden">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
                Active Titles
              </span>
              <h2 className="flex items-center gap-2.5 font-display text-2xl font-extrabold uppercase tracking-tight text-neutral-950 dark:text-white sm:text-3xl">
                <Gamepad2 className="h-6 w-6 shrink-0 text-[#c6a15b]" />
                Official Games
              </h2>
            </div>
            <Link
              href="/games"
              className="text-xs font-bold uppercase tracking-wider text-amber-700 hover:underline dark:text-[#e0b86b]"
            >
              All Games →
            </Link>
          </div>

          {games.length === 0 ? (
            <Card className="py-10 text-center text-sm text-neutral-600 dark:text-neutral-300">
              Official game titles will appear here once configured.
            </Card>
          ) : (
            <div className="flex w-full gap-3 overflow-x-auto pb-3 snap-x snap-mandatory sm:gap-4">
              {games.map((g: any) => (
                <Link
                  key={g.id}
                  href={`/games/${g.slug}`}
                  className="group block w-[260px] shrink-0 snap-start sm:w-80"
                >
                  <Card className="flex items-center justify-between gap-4 px-5 py-4 transition group-hover:border-[#c6a15b]">
                    <div className="flex min-w-0 items-center gap-3.5">
                      {g.logoUrl ? (
                        <img
                          src={g.logoUrl}
                          alt={g.name}
                          className="h-12 w-12 shrink-0 rounded-xl border border-neutral-200 bg-neutral-950 p-1.5 object-contain dark:border-neutral-800" loading="lazy" decoding="async"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-neutral-800 bg-black font-display text-base font-black text-[#f3d383]">
                          {(g.name || 'GM').slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <h3 className="truncate font-display text-xl font-black uppercase tracking-tight text-neutral-950 transition-colors group-hover:text-amber-700 dark:text-white dark:group-hover:text-[#f3d383]">
                        {g.name}
                      </h3>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-neutral-400 transition group-hover:translate-x-0.5 group-hover:text-[#c6a15b]" />
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Featured Tournaments */}
        <section className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
                Season Circuit
              </span>
              <h2 className="font-display text-3xl font-extrabold uppercase tracking-tight text-neutral-950 dark:text-white flex items-center gap-2.5">
                <Trophy className="h-6 w-6 text-[#c6a15b]" />
                Featured Tournaments
              </h2>
            </div>
            <Link
              href="/tournaments"
              className="text-xs font-bold uppercase tracking-wider text-amber-700 hover:underline dark:text-[#e0b86b]"
            >
              All Tournaments →
            </Link>
          </div>

          {tournaments.length === 0 ? (
            <Card className="py-10 text-center text-sm text-neutral-600 dark:text-neutral-300">
              Upcoming tournaments will appear here once published.
            </Card>
          ) : (
            <div className={`grid gap-6 ${gridColsClass}`}>
              {tournaments.map((t: any) => (
                <TournamentCard key={t.id} tournament={t} />
              ))}
            </div>
          )}
        </section>

        {/* Participating Colleges Directory */}
        <CollegeDirectorySection initialColleges={colleges} />
      </div>
    </div>
  );
}

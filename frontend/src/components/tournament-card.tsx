import React from 'react';
import Link from 'next/link';
import { MapPin, Users, ArrowRight } from 'lucide-react';
import { formatDateRange, formatEnumLabel } from '@/lib/format';

export function getTournamentBanner(level?: string, customBanner?: string | null): string {
  if (customBanner) return customBanner;
  switch (level) {
    case 'NATIONAL':
      return '/images/banners/finals-gold.jpg';
    case 'STATE':
      return '/images/hero-banner.jpg';
    default:
      return '/images/banners/arena-crimson.jpg';
  }
}

function getLiveMarker(status: string): { label: string; dotClass: string } | null {
  if (status === 'IN_PROGRESS' || status === 'LIVE') {
    return { label: 'Live', dotClass: 'bg-emerald-400' };
  }
  if (status === 'REGISTRATION_OPEN') {
    return { label: 'Open', dotClass: 'bg-[#e5be6c]' };
  }
  return null;
}

export function TournamentCard({ tournament: t }: { tournament: any }) {
  const banner = getTournamentBanner(t.level, t.bannerUrl);
  const live = getLiveMarker(t.status);

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm transition-all hover:border-[#c6a15b]/60 hover:shadow-lg dark:border-neutral-800 dark:bg-black">
      {/* Tournament Visual Banner */}
      <div className="relative h-44 w-full overflow-hidden bg-black">
        <img
          src={banner}
          alt={t.name}
          className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105" loading="lazy" decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/20" />

        {live && (
          <div className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-white backdrop-blur-sm">
            <span className={`h-2 w-2 rounded-full ${live.dotClass}`} />
            {live.label}
          </div>
        )}

        <div className="absolute inset-x-4 bottom-3 flex items-center justify-between gap-2 text-xs font-semibold text-neutral-200">
          <span className="inline-flex items-center gap-2 uppercase tracking-wider text-[#f3d383]">
            {t.game?.logoUrl && (
              <img
                src={t.game.logoUrl}
                alt={t.game.name}
                className="h-5 w-5 rounded bg-black/80 p-0.5 object-contain ring-1 ring-white/25" loading="lazy" decoding="async"
              />
            )}
            <span>{t.game?.name || 'Esports'}</span>
          </span>
          <span className="text-neutral-300">{formatDateRange(t.startDate, t.endDate)}</span>
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        <div className="space-y-2">
          <h3 className="text-lg font-bold leading-snug text-neutral-950 transition-colors group-hover:text-amber-800 dark:text-white dark:group-hover:text-[#e0b86b]">
            {t.name}
          </h3>

          <div className="space-y-1 text-xs text-neutral-600 dark:text-neutral-300">
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#c6a15b]" />
              <span className="truncate">{formatEnumLabel(t.venueOrOnline)}</span>
            </div>
            <div className="flex items-center gap-2">
              <Users className="h-3.5 w-3.5 shrink-0 text-[#c6a15b]" />
              <span>
                {t._count?.entries ?? 0} / {t.maxSlots} Teams • {formatEnumLabel(t.format)}
              </span>
            </div>
          </div>
        </div>

        <Link
          href={`/tournaments/${t.id}`}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 transition group-hover:border-[#c6a15b] group-hover:bg-[#c6a15b] group-hover:text-black dark:border-neutral-800 dark:bg-neutral-950 dark:text-white dark:group-hover:border-[#c6a15b] dark:group-hover:bg-[#c6a15b] dark:group-hover:text-black"
        >
          View Tournament
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

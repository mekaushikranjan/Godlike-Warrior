'use client';

import React, { useEffect, useState } from 'react';
import { CardGridSkeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ExternalLink,
  Handshake,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatEnumLabel } from '@/lib/format';
import { Badge, Button, Card } from '@/components/ui/primitives';

const TIER_INFO = [
  {
    tier: 'TITLE',
    name: 'Title Sponsor',
    badge: '1 Slot / Event',
    benefits:
      'Brand name alongside tournament title, top event banner, bracket & results placement, social mentions, and winner certificates.',
  },
  {
    tier: 'GOLD',
    name: 'Gold Sponsor',
    badge: 'High Visibility',
    benefits:
      'Featured banner on tournament and bracket pages, logo on the official Sponsors page, and announcement mentions.',
  },
  {
    tier: 'SILVER',
    name: 'Silver Sponsor',
    badge: 'Event Supporter',
    benefits:
      'Logo placement on the tournament page and official Sponsors directory with outbound brand link.',
  },
  {
    tier: 'PARTNER',
    name: 'Prize & Community Partner',
    badge: 'In-Kind / Services',
    benefits:
      'Credited alongside sponsored prizes, equipment, venue, shoutcasters, or community support.',
  },
];

export default function SponsorsPage() {
  const [sponsors, setSponsors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ sponsors: any[] }>('/public/sponsors/live')
      .then((d) => setSponsors(d.sponsors || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  function trackClick(id: string) {
    apiFetch(`/public/sponsors/${id}/click`, { method: 'POST' }).catch(() => {});
  }

  return (
    <div className="pb-20">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black px-6 py-16 text-white">
        <img
          src="/images/hero-banner.jpg"
          alt="Sponsor GodLike Warriors"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-45" loading="lazy" decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-black/40" />

        <div className="relative z-10 mx-auto flex max-w-6xl flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#c6a15b] px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-black">
              <Handshake className="h-3.5 w-3.5" />
              Official Sponsorships
            </span>
            <h1 className="font-display text-4xl font-black italic uppercase tracking-tight sm:text-5xl">
              Partner With GodLike Warriors
            </h1>
            <p className="text-sm leading-relaxed text-neutral-200">
              Support specific campus qualifiers, city championships, state finals, or the full
              season through cash, prizes in kind, equipment, venue, or media support. No account
              required to apply.
            </p>
          </div>

          <Link href="/sponsors/apply">
            <Button className="gold-gradient text-black font-bold px-6 py-3">
              <span>Apply to Sponsor</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </section>

      <div className="mx-auto mt-12 max-w-6xl space-y-16 px-4">
        {/* Live Sponsors */}
        <section className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
                Active Partners
              </span>
              <h2 className="font-display text-3xl font-black uppercase tracking-tight">
                Approved &amp; Live Sponsors
              </h2>
            </div>
            <Link
              href="/sponsors/apply"
              className="text-xs font-bold uppercase tracking-wider text-amber-700 hover:underline dark:text-[#e0b86b]"
            >
              Become a Sponsor →
            </Link>
          </div>

          {loading ? (
            <CardGridSkeleton cards={6} withHero={false} />
          ) : sponsors.length === 0 ? (
            <Card className="flex flex-col items-center justify-between gap-4 p-8 text-center sm:flex-row sm:text-left">
              <div className="space-y-1">
                <div className="font-display text-xl font-black uppercase">
                  Sponsorship Slots Open For Season 2027–28
                </div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Apply to back a specific tournament, regional stage, or the full national circuit.
                </p>
              </div>
              <Link href="/sponsors/apply">
                <Button className="gold-gradient text-black font-bold">Apply Now</Button>
              </Link>
            </Card>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {sponsors.map((s) => (
                <Card key={s.id} className="flex flex-col justify-between gap-4 p-5">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      {s.logoUrl ? (
                        <img
                          src={s.logoUrl}
                          alt={s.companyName}
                          className="h-14 w-24 rounded-xl border border-neutral-200 bg-black p-1.5 object-contain dark:border-neutral-800" loading="lazy" decoding="async"
                        />
                      ) : (
                        <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-black font-display text-lg font-black text-[#f3d383]">
                          {s.companyName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <Badge tone="gold">{formatEnumLabel(s.tier)}</Badge>
                    </div>

                    <div>
                      <h3 className="font-display text-xl font-black uppercase">{s.companyName}</h3>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        {s.tournament ? s.tournament.name : 'Full Season Partner'} •{' '}
                        {formatEnumLabel(s.supportType || 'PARTNER')}
                      </p>
                    </div>

                    {s.offerDescription && (
                      <p className="line-clamp-2 text-xs text-neutral-600 dark:text-neutral-300">
                        {s.offerDescription}
                      </p>
                    )}
                  </div>

                  {s.websiteUrl && (
                    <a
                      href={s.websiteUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => trackClick(s.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 hover:underline dark:text-[#f3d383]"
                    >
                      <span>Visit Partner</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* Tiers & Benefits */}
        <section className="space-y-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
              Sponsorship Structure
            </span>
            <h2 className="font-display text-3xl font-black uppercase tracking-tight">
              Tiers &amp; Benefits
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {TIER_INFO.map((t) => (
              <Card key={t.tier} className="space-y-3 p-5">
                <div className="flex items-center justify-between gap-2">
                  <Award className="h-5 w-5 text-[#c6a15b]" />
                  <Badge tone="neutral">{t.badge}</Badge>
                </div>
                <h3 className="font-display text-xl font-black uppercase">{t.name}</h3>
                <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                  {t.benefits}
                </p>
              </Card>
            ))}
          </div>
        </section>

        {/* Fair Play & Student-Safe Policy */}
        <section className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-3 p-6">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
              <h3 className="font-display text-xl font-black uppercase text-neutral-950 dark:text-white">
                Accepted Sponsors &amp; Support
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              Open to companies, startups, hardware &amp; gaming brands, local cafes &amp; LAN
              centers, alumni, individuals, and college bodies. Support can be Cash, Prizes in Kind,
              Equipment, Venue &amp; Services, Media &amp; Talent, Promotion, or Travel &amp; Stay.
            </p>
          </Card>

          <Card className="space-y-3 p-6">
            <div className="flex items-center gap-2 text-[#c6a15b]">
              <ShieldCheck className="h-5 w-5" />
              <h3 className="font-display text-xl font-black uppercase">
                Student-Safe &amp; Fair Play Rules
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              Betting, gambling, real-money gaming, tobacco, alcohol, and adult brands are strictly
              prohibited. Sponsors never receive player personal data and have zero influence over
              seeding, entries, match results, or disputes.
            </p>
          </Card>
        </section>
      </div>
    </div>
  );
}

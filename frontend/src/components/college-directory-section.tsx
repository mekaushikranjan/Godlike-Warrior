'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  ExternalLink,
  MapPin,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { formatEnumLabel } from '@/lib/format';
import { Badge, Card } from '@/components/ui/primitives';

export interface PublicCollegeItem {
  id: string;
  slug: string;
  name: string;
  type: string;
  affiliatedUniversity?: string | null;
  city: string;
  state: string;
  officialWebsite?: string | null;
  logoUrl?: string | null;
  description?: string | null;
  adminUser?: { name: string } | null;
  _count?: { teams: number; players: number };
}

export function CollegeDirectorySection({
  initialColleges,
  hideHeading = false,
}: {
  initialColleges: PublicCollegeItem[];
  hideHeading?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [selectedState, setSelectedState] = useState('ALL');

  const states = useMemo(() => {
    const set = new Set<string>();
    initialColleges.forEach((c) => {
      if (c.state?.trim()) set.add(c.state.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [initialColleges]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialColleges.filter((c) => {
      if (selectedState !== 'ALL' && c.state.trim().toLowerCase() !== selectedState.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.state.toLowerCase().includes(q) ||
        (c.affiliatedUniversity || '').toLowerCase().includes(q) ||
        (c.adminUser?.name || '').toLowerCase().includes(q)
      );
    });
  }, [initialColleges, query, selectedState]);

  return (
    <section id="colleges" className="space-y-6">
      {!hideHeading ? (
        <div className="flex items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
              Verified Institutions
            </span>
            <h2 className="flex items-center gap-2.5 font-display text-3xl font-extrabold uppercase tracking-tight text-neutral-950 dark:text-white">
              <Building2 className="h-6 w-6 text-[#c6a15b]" />
              Participating Colleges
            </h2>
          </div>
          <Link
            href="/colleges"
            className="text-xs font-bold uppercase tracking-wider text-amber-700 hover:underline dark:text-[#e0b86b]"
          >
            All Colleges →
          </Link>
        </div>
      ) : (
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Showing {filtered.length} of {initialColleges.length} verified college
            {initialColleges.length === 1 ? '' : 's'}
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:flex-row lg:w-auto">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search college, city, or admin..."
                aria-label="Search participating colleges"
                className="h-11 w-full rounded-xl border border-neutral-200 bg-white pl-10 pr-4 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-[#c6a15b] focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:placeholder:text-neutral-500"
              />
            </div>
            {states.length > 0 && (
              <select
                value={selectedState}
                onChange={(e) => setSelectedState(e.target.value)}
                aria-label="Filter colleges by state"
                className="h-11 rounded-xl border border-neutral-200 bg-white px-3.5 text-sm font-medium text-neutral-950 focus:border-[#c6a15b] focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white"
              >
                <option value="ALL">All States</option>
                {states.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <Card className="py-10 text-center text-sm text-neutral-600 dark:text-neutral-300">
          {initialColleges.length === 0
            ? 'Verified colleges and campus admins will appear here once approved.'
            : `No verified colleges matched "${query.trim()}".`}
        </Card>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((college) => {
            const initials = college.name
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase() || '')
              .join('');

            return (
              <Card
                key={college.id}
                className="flex flex-col justify-between gap-4 p-5 transition hover:border-[#c6a15b]/70"
              >
                <div className="space-y-4">
                  {/* Top Header: Logo + Name + Type */}
                  <div className="flex items-start gap-3.5">
                    {college.logoUrl ? (
                      <img
                        src={college.logoUrl}
                        alt={`${college.name} logo`}
                        className="h-14 w-14 shrink-0 rounded-xl border border-neutral-200 bg-black p-1 object-contain dark:border-neutral-800" loading="lazy" decoding="async"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-neutral-800 bg-black font-display text-lg font-black text-[#f3d383]">
                        {initials || 'GLW'}
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="gold">{formatEnumLabel(college.type)}</Badge>
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                          <ShieldCheck className="h-3 w-3" />
                          Verified
                        </span>
                      </div>
                      <h3 className="line-clamp-2 font-display text-xl font-black uppercase leading-tight tracking-tight text-neutral-950 dark:text-white">
                        {college.name}
                      </h3>
                    </div>
                  </div>

                  {/* Institutional Details */}
                  <div className="space-y-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#c6a15b]" />
                      <span className="truncate">
                        {college.city}, {college.state}
                      </span>
                    </div>

                    {college.affiliatedUniversity && (
                      <div className="truncate pl-5 text-[11px] text-neutral-500 dark:text-neutral-400">
                        Affiliated: {college.affiliatedUniversity}
                      </div>
                    )}

                    {college.adminUser?.name && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <UserCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        <span className="truncate">
                          Campus Admin:{' '}
                          <strong className="font-semibold text-neutral-950 dark:text-white">
                            {college.adminUser.name}
                          </strong>
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer Stats & Website */}
                <div className="flex items-center justify-between gap-2 border-t border-neutral-200 pt-3 text-[11px] font-semibold text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-[#c6a15b]" />
                      {college._count?.teams ?? 0} Teams
                    </span>
                    <span>•</span>
                    <span>{college._count?.players ?? 0} Players</span>
                  </div>

                  {college.officialWebsite && (
                    <a
                      href={college.officialWebsite}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-amber-700 hover:underline dark:text-[#f3d383]"
                    >
                      <span>Website</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}

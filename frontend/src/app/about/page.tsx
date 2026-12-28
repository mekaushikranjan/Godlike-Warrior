import Link from 'next/link';
import {
  ArrowRight,
  CalendarCheck2,
  Compass,
  Scale,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { API_BASE } from '@/lib/api';
import { FaqAccordion } from '@/components/faq-accordion';

export const revalidate = 30;

async function getAboutData() {
  try {
    if (!API_BASE) return null;
    const res = await fetch(`${API_BASE}/public/overview`, { next: { revalidate: 30 } });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

const CORE_TEAM = [
  {
    key: 'teamPrakhar',
    name: 'Prakhar Ranjan',
    role: 'Head of Operations',
    image: '/images/team/prakhar.png',
    bio: 'Leads end-to-end league operations, seasonal execution, and operational readiness across every competition tier.',
  },
  {
    key: 'teamKrishna',
    name: 'Krishna',
    role: 'Face & Voice of Indian Esports',
    image: '/images/team/krishna.png',
    bio: 'Represents the circuit on stage and broadcast, uniting players, fans, and Indian esports culture.',
  },
  {
    key: 'teamAsh',
    name: 'Ash',
    role: 'Tournament Operations',
    image: '/images/team/ash.jpg',
    bio: 'Oversees bracket progression, match scheduling, proof checks, and fair-play execution on match days.',
  },
  {
    key: 'teamBhuvan',
    name: 'Bhuvan',
    role: 'Community & Event Lead',
    image: '/images/team/bhuvan.jpg',
    bio: 'Coordinates campus leaders, regional LAN hubs, and player engagement across cities.',
  },
  {
    key: 'teamAryan',
    name: 'Aryan',
    role: 'Competitive Strategy',
    image: '/images/team/aryan.png',
    bio: 'Shapes tournament formats, competitive standards, and talent pathways across featured titles.',
  },
];

const STAGES = [
  {
    num: '01',
    name: 'Campus Qualifiers',
    owner: 'Campus Leaders',
    note: 'Verified players compete inside their own campus.',
  },
  {
    num: '02',
    name: 'City Championships',
    owner: 'City Foremen',
    note: 'Qualified teams clash across city LAN hubs and online lobbies.',
  },
  {
    num: '03',
    name: 'State Championship',
    owner: 'League Ops',
    note: 'City champions compete for the official state title.',
  },
  {
    num: '04',
    name: 'National Finals',
    owner: 'Main Stage',
    note: 'State champions battle on the national main stage.',
  },
];

const GUARDRAILS = [
  {
    num: '01',
    icon: Scale,
    title: 'Dual-Review Match Integrity',
    text: 'Results above campus level require verified screenshots or video proof and official sign-off. Any correction to a locked score demands a written reason, independent second-reviewer approval, and a permanent audit record.',
    href: '/rules',
    cta: 'Read Fair Play Rules',
  },
  {
    num: '02',
    icon: CalendarCheck2,
    title: 'Structured Season Calendars',
    text: 'Every academic cycle is mapped in advance with automated clash checks around university exam periods, festivals, same-game overlaps, and advancement buffers—notifying organisers instantly if dates move.',
    href: '/tournaments',
    cta: 'View Season Schedule',
  },
  {
    num: '03',
    icon: ShieldCheck,
    title: 'Vetted Sponsors & DPDP Security',
    text: 'Sponsor partners are vetted for student-safe compliance (excluding betting, gambling, tobacco, alcohol, and adult categories), while two-factor login and AES-256 encrypted documents protect every participant record.',
    href: '/privacy',
    cta: 'DPDP Privacy Policy',
  },
];

export default async function AboutPage() {
  const data = await getAboutData();
  const faqs = data?.faqs || [];
  const aboutImages: Record<string, string> = data?.aboutImages || {};
  const leadMember = CORE_TEAM[0];
  const restTeam = CORE_TEAM.slice(1);

  return (
    <div className="pb-24">
      {/* Cinematic Stage Hero (no filter pills) */}
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black px-5 py-14 text-white sm:px-6 sm:py-24">
        <img
          src={aboutImages.heroBanner || '/images/hero-banner.jpg'}
          alt="GodLike Warriors Championship Stage"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/65 to-black/35" />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/40" />

        <div className="relative z-10 mx-auto max-w-6xl space-y-7">
          <div className="max-w-3xl space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#c6a15b] px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-black shadow">
              <Sparkles className="h-3.5 w-3.5" />
              About GodLike Warriors
            </span>
            <h1 className="font-display text-5xl font-black italic uppercase leading-[0.94] tracking-tight sm:text-6xl md:text-7xl">
              INDIA&apos;S ESPORTS{' '}
              <span className="bg-gradient-to-r from-[#f3d383] via-[#e0b86b] to-[#c6a15b] bg-clip-text text-transparent">
                CIRCUIT
              </span>
            </h1>
            <p className="text-sm leading-relaxed text-neutral-200 sm:text-base">
              Launched by <strong>GodLike Esports</strong>, the <strong>GodLike Warriors</strong>{' '}
              community leadership and talent-search initiative builds physical, localized esports
              communities across Indian cities and campuses—from Delhi, Mumbai, and Bengaluru to
              emerging hubs like Patna, Guwahati, and Bhubaneswar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/tournaments"
              className="gold-gradient inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs font-bold uppercase tracking-wider text-black shadow transition"
            >
              <Trophy className="h-4 w-4" />
              Explore Tournaments
            </Link>
            <Link
              href="/colleges"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-black/60 px-5 py-3 text-xs font-bold uppercase tracking-wider text-white backdrop-blur transition hover:border-[#c6a15b] hover:text-[#f3d383]"
            >
              Participating Colleges
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto mt-10 max-w-6xl space-y-16 px-4 sm:mt-16 sm:space-y-24 sm:px-6">
        {/* Beat 1: Image Left / Text Right — The Movement */}
        <section id="movement" className="grid items-center gap-6 lg:grid-cols-12 lg:gap-12">
          <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-950 shadow-xl dark:border-neutral-800 sm:rounded-3xl lg:col-span-6">
            <img
              src={aboutImages.beat1Stage || '/images/about-stage-team.jpg'}
              alt="GodLike Warriors championship stage"
              loading="lazy"
              decoding="async"
              className="aspect-[16/10] w-full object-cover"
            />
          </div>

          <div className="space-y-3 sm:space-y-4 lg:col-span-6">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
              The Movement
            </span>
            <h2 className="font-display text-2xl font-black uppercase leading-tight tracking-tight text-neutral-950 dark:text-white sm:text-4xl">
              From Grassroots To The National Stage
            </h2>
            <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
              Established in Mumbai on November 2, 2018, GodLike Esports has built
              championship-winning rosters across BGMI, Call of Duty: Mobile, and Free Fire while
              representing India on global stages including the Esports World Cup Club Partner
              Program.
            </p>
            <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
              <strong>GodLike Warriors</strong> brings that same competitive discipline to
              campuses and cities across India—equipping Campus Leaders and City Foremen to form
              gaming clubs, activate local LAN cafes, and give everyday players a fair,
              merit-based path upward.
            </p>
          </div>
        </section>

        {/* Beat 2: Text Left / Image Right — GodLike Warriors Program */}
        <section id="program" className="grid items-center gap-6 lg:grid-cols-12 lg:gap-12">
          <div className="order-2 space-y-4 lg:order-1 lg:col-span-6">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
              GodLike Warriors Program
            </span>
            <h2 className="font-display text-2xl font-black uppercase leading-tight tracking-tight text-neutral-950 dark:text-white sm:text-4xl">
              Campus Managers &amp; City Foremen
            </h2>
            <div className="space-y-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
              <p>
                <strong className="text-neutral-950 dark:text-white">
                  Campus Managers &amp; City Foremen:
                </strong>{' '}
                Campus Managers form college esports committees, partner with faculty mentors and IT
                teams for gaming lounges, and run campus events; City Foremen turn local internet
                cafes into LAN hubs, host city qualifiers, and bring in regional partners.
              </p>
              <p>
                <strong className="text-neutral-950 dark:text-white">
                  Perks &amp; Pro Pathway:
                </strong>{' '}
                Selected Warriors gain direct interaction with GodLike Esports management, creators,
                and pro rosters, official platform features, early access to merchandise,
                incentivized roles, and invitations to visit the official GodLike bootcamp.
              </p>
            </div>
          </div>

          <div className="order-1 overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-950 shadow-xl dark:border-neutral-800 sm:rounded-3xl lg:order-2 lg:col-span-6">
            <img
              src={aboutImages.beat2Ops || '/images/about-organisers-ops.jpg'}
              alt="Tournament operations managers reviewing live brackets"
              loading="lazy"
              decoding="async"
              className="aspect-[16/10] w-full object-cover"
            />
          </div>
        </section>

        {/* Beat 3: Image Left / Text Right — Nationwide Footprint */}
        <section id="footprint" className="grid items-center gap-6 lg:grid-cols-12 lg:gap-12">
          <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-950 shadow-xl dark:border-neutral-800 sm:rounded-3xl lg:col-span-6">
            <img
              src={aboutImages.beat3Arena || '/images/hero-banner.jpg'}
              alt="GodLike Warriors Pan-India Esports Arena"
              loading="lazy"
              decoding="async"
              className="aspect-[16/10] w-full object-cover"
            />
          </div>

          <div className="space-y-3 sm:space-y-4 lg:col-span-6">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
              Nationwide Footprint
            </span>
            <h2 className="font-display text-2xl font-black uppercase leading-tight tracking-tight text-neutral-950 dark:text-white sm:text-4xl">
              Tier-1 Metros To Emerging Hubs
            </h2>
            <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
              Operating across major metros—<strong>Delhi, Mumbai, Bengaluru, Hyderabad, Chennai,
              Kolkata, and Pune</strong>—and fast-growing regional hubs including{' '}
              <strong>Patna, Guwahati, and Bhubaneswar</strong>.
            </p>
            <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
              Competitions span <strong>BGMI</strong>, <strong>VALORANT</strong>,{' '}
              <strong>Counter-Strike 2</strong>, <strong>EAFC</strong>,{' '}
              <strong>Trackmania</strong>, and <strong>Free Fire India</strong>—with dedicated
              rulesets, role structures, and verified stat tracking per game.
            </p>
          </div>
        </section>

        {/* Beat 4: Text Left / Image Right — Community & Talent Pathway */}
        <section className="grid items-center gap-6 lg:grid-cols-12 lg:gap-12">
          <div className="order-2 space-y-3 sm:space-y-4 lg:order-1 lg:col-span-6">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
              Community &amp; Talent Pathway
            </span>
            <h2 className="font-display text-2xl font-black uppercase leading-tight tracking-tight text-neutral-950 dark:text-white sm:text-4xl">
              Mentorship, Merch &amp; Bootcamp Access
            </h2>
            <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
              GodLike Warriors bridges everyday gamers, local tournament organisers, and
              professional esports management—spotlighting standout campus managers, city
              foremen, and rising players across official GodLike broadcasts.
            </p>
            <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
              Top performers unlock early access to official GodLike merchandise drops,
              incentivized operational roles, direct sessions with pro athletes and creators, and
              invitations to the 25,000+ sq. ft. GodLike Esports bootcamp in Mumbai.
            </p>
          </div>

          <div className="order-1 overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-950 shadow-xl dark:border-neutral-800 sm:rounded-3xl lg:order-2 lg:col-span-6">
            <img
              src={aboutImages.beat4Perks || '/images/about-stage-team.jpg'}
              alt="GodLike Warriors National Championship Stage"
              loading="lazy"
              decoding="async"
              className="aspect-[16/10] w-full object-cover"
            />
          </div>
        </section>

        {/* Core Team: Featured Lead + 4-Column Roster */}
        <section id="team" className="space-y-8 border-t border-neutral-200 pt-16 dark:border-neutral-800">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
                <Users className="h-3.5 w-3.5" />
                Core Members
              </span>
              <h2 className="font-display text-3xl font-black uppercase tracking-tight text-neutral-950 dark:text-white sm:text-4xl">
                Team &amp; Operations Leadership
              </h2>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              The operations leads, voices, and organisers steering GodLike Warriors across every
              region and match day.
            </p>
          </div>

          {/* Featured Lead Card */}
          <div className="grid items-center overflow-hidden rounded-3xl border border-[#c6a15b]/35 bg-white shadow-lg dark:bg-black md:grid-cols-12">
            <div className="relative aspect-[4/3] w-full overflow-hidden bg-neutral-950 md:col-span-5 md:aspect-auto md:h-full md:min-h-[280px]">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(198,161,91,0.26),transparent_68%)]" />
              <img
                src={aboutImages[leadMember.key] || leadMember.image}
                alt={leadMember.name}
                loading="lazy"
                decoding="async"
                className="relative z-10 h-full w-full object-cover object-top"
              />
            </div>
            <div className="space-y-3 p-7 md:col-span-7 md:p-10">
              <span className="inline-block rounded-md bg-[#c6a15b]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-amber-700 dark:text-[#f3d383]">
                {leadMember.role}
              </span>
              <h3 className="font-display text-3xl font-black uppercase tracking-tight text-neutral-950 dark:text-white sm:text-4xl">
                {leadMember.name}
              </h3>
              <p className="max-w-xl text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                {leadMember.bio}
              </p>
            </div>
          </div>

          {/* Remaining 4 Core Members */}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {restTeam.map((member) => (
              <div
                key={member.name}
                className="group overflow-hidden rounded-2xl border border-neutral-200 bg-white transition-all hover:-translate-y-0.5 hover:border-[#c6a15b]/70 hover:shadow-xl dark:border-neutral-800 dark:bg-black"
              >
                <div className="relative aspect-[4/4] w-full overflow-hidden bg-neutral-950">
                  <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(198,161,91,0.22),transparent_68%)]" />
                  <img
                    src={aboutImages[member.key] || member.image}
                    alt={member.name}
                    loading="lazy"
                    decoding="async"
                    className="relative z-10 h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-t from-black via-black/25 to-transparent" />
                  <div className="absolute inset-x-4 bottom-3 z-30">
                    <div className="text-[10px] font-bold uppercase tracking-widest text-[#f3d383]">
                      {member.role}
                    </div>
                    <h3 className="font-display text-2xl font-black uppercase tracking-tight text-white">
                      {member.name}
                    </h3>
                  </div>
                </div>
                <div className="p-4">
                  <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                    {member.bio}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Four-Stage Circuit Progression */}
        <section id="pathway" className="space-y-8 border-t border-neutral-200 pt-16 dark:border-neutral-800">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
                <Compass className="h-3.5 w-3.5" />
                Competition Pathway
              </span>
              <h2 className="font-display text-3xl font-black uppercase tracking-tight text-neutral-950 dark:text-white sm:text-4xl">
                Four-Stage Circuit
              </h2>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              Every verified squad climbs the same structured ladder from local campus qualifiers to
              the national championship stage.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STAGES.map((stage) => (
              <div
                key={stage.num}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-[#c6a15b]/70 dark:border-neutral-800 dark:bg-black"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-4xl font-black italic text-[#c6a15b]">
                      {stage.num}
                    </span>
                    <span className="rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-neutral-600 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-300">
                      {stage.owner}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                    {stage.name}
                  </h3>
                  <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                    {stage.note}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Platform Standards */}
        <section id="guardrails" className="space-y-8 border-t border-neutral-200 pt-16 dark:border-neutral-800">
          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
              Platform Standards
            </span>
            <h2 className="font-display text-3xl font-black uppercase tracking-tight text-neutral-950 dark:text-white sm:text-4xl">
              Fair Play, Sponsors &amp; Privacy
            </h2>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {GUARDRAILS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.num}
                  className="flex flex-col justify-between gap-5 rounded-2xl border border-neutral-200 bg-white p-6 transition hover:border-[#c6a15b]/70 dark:border-neutral-800 dark:bg-black"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#c6a15b]/15 text-[#c6a15b]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="font-display text-2xl font-black italic text-neutral-300 dark:text-neutral-700">
                        {item.num}
                      </span>
                    </div>
                    <h3 className="font-display text-xl font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                      {item.text}
                    </p>
                  </div>

                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 hover:underline dark:text-[#f3d383]"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        </section>

        {/* FAQs */}
        {faqs.length > 0 && (
          <section id="faq" className="grid gap-10 border-t border-neutral-200 pt-16 dark:border-neutral-800 lg:grid-cols-[1fr_1.4fr]">
            <div className="space-y-4">
              <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
                FAQ
              </span>
              <h2 className="font-display text-4xl font-black uppercase leading-none tracking-tight text-neutral-950 dark:text-white">
                Common Questions
              </h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-300">
                Everything campus leaders, players, and partners ask before joining the season.
              </p>
              <Link
                href="/faq"
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 hover:underline dark:text-[#f3d383]"
              >
                View All FAQs
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <FaqAccordion items={faqs} />
          </section>
        )}

        {/* Closing CTA Banner */}
        <section className="relative overflow-hidden rounded-3xl border border-neutral-800 bg-black px-8 py-10 text-white shadow-2xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(198,161,91,0.18),transparent_60%)]"
          />
          <div className="relative z-10 flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#f3d383]">
                Season Circuit
              </div>
              <h2 className="font-display text-3xl font-black uppercase tracking-tight sm:text-4xl">
                Ready To Compete?
              </h2>
              <p className="max-w-xl text-xs leading-relaxed text-neutral-300 sm:text-sm">
                Browse active qualifiers and championship brackets across India, or apply to
                sponsor an upcoming event.
              </p>
            </div>

            <div className="flex w-full shrink-0 flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-center">
              <Link
                href="/tournaments"
                className="gold-gradient inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-6 py-3 text-xs font-bold uppercase tracking-widest text-black shadow transition"
              >
                Explore Tournaments
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
              <Link
                href="/sponsors"
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/20 bg-white/5 px-6 py-3 text-xs font-bold uppercase tracking-widest text-white transition hover:border-[#c6a15b] hover:text-[#f3d383]"
              >
                Partner / Sponsor
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

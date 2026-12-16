import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { API_BASE } from '@/lib/api';
import { FaqAccordion } from '@/components/faq-accordion';

export const dynamic = 'force-dynamic';

async function getAboutData() {
  try {
    if (!API_BASE) return null;
    const res = await fetch(`${API_BASE}/public/overview`, { cache: 'no-store' });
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
    key: 'teamSanjay',
    name: 'Sanjoy Kumar Singh',
    role: 'Operations & Leadership',
    image: '/images/team/sanjoy.png',
    bio: 'Guides organizational governance, institutional partnerships, and long-term operational stability.',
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
    title: 'Dual-Review Match Integrity',
    text: 'Results above campus level require verified screenshots or video proof and official sign-off. Any correction to a locked score demands a written reason, independent second-reviewer approval, and a permanent audit record.',
  },
  {
    num: '02',
    title: 'Structured Season Calendars',
    text: 'Every academic cycle is mapped in advance with automated clash checks around university exam periods, festivals, same-game overlaps, and advancement buffers—notifying organisers instantly if dates move.',
  },
  {
    num: '03',
    title: 'Vetted Sponsors & DPDP Security',
    text: 'Sponsor partners are vetted for student-safe compliance (excluding betting, gambling, tobacco, alcohol, and adult categories), while two-factor login and AES-256 encrypted documents protect every participant record.',
  },
];

export default async function AboutPage() {
  const data = await getAboutData();
  const faqs = data?.faqs || [];
  const aboutImages: Record<string, string> = data?.aboutImages || {};

  return (
    <div className="pb-24">
      {/* Redesigned Stage Hero */}
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black px-6 py-20 text-white">
        <img
          src={aboutImages.heroBanner || '/images/hero-banner.jpg'}
          alt="GodLike Warriors Championship Stage"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-55" loading="lazy" decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/60 to-black/35" />

        <div className="relative z-10 mx-auto max-w-6xl">
          <div className="max-w-3xl space-y-4">
            <span className="inline-block rounded-md bg-[#c6a15b] px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-black">
              About GodLike Warriors
            </span>
            <h1 className="font-display text-5xl font-black italic uppercase leading-[0.95] tracking-tight sm:text-6xl md:text-7xl">
              INDIA&apos;S ESPORTS CIRCUIT
            </h1>
            <p className="text-sm leading-relaxed text-neutral-200 sm:text-base">
              Launched by <strong>GodLike Esports</strong>, the <strong>GodLike Warriors</strong>{' '}
              community leadership and talent-search initiative builds physical, localized esports
              communities across Indian cities and campuses—from Delhi, Mumbai, and Bengaluru to
              emerging hubs like Patna, Guwahati, and Bhubaneswar.
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto mt-16 max-w-6xl space-y-24 px-4">
        {/* Beat 1: Image Left / Text Right — The Movement */}
        <section className="grid items-center gap-12 lg:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-black shadow-xl dark:border-neutral-800">
            <img
              src={aboutImages.beat1Stage || '/images/about-stage-team.jpg'}
              alt="GodLike Warriors championship stage"
              className="aspect-[16/10] w-full object-cover" loading="lazy" decoding="async"
            />
          </div>

          <div className="space-y-4">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
              The Movement
            </span>
            <h2 className="font-display text-3xl font-black uppercase leading-tight tracking-tight text-neutral-950 dark:text-white sm:text-4xl">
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
              gaming clubs, activate local LAN cafes, and give everyday players a fair, merit-based
              path upward.
            </p>
          </div>
        </section>

        {/* Beat 2: Text Left / Image Right — GodLike Warriors Program */}
        <section className="grid items-center gap-12 lg:grid-cols-2">
          <div className="order-2 space-y-5 lg:order-1">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
              GodLike Warriors Program
            </span>
            <h2 className="font-display text-3xl font-black uppercase leading-tight tracking-tight text-neutral-950 dark:text-white sm:text-4xl">
              Campus Managers &amp; City Foremen
            </h2>
            <div className="space-y-4 text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
              <p>
                <strong className="text-neutral-950 dark:text-white">
                  Campus Managers &amp; City Foremen:
                </strong>{' '}
                GodLike Warriors recruits passionate leaders in two distinct roles—Campus Managers
                who form college esports committees, partner with faculty mentors and IT teams for
                gaming lounges, and run campus events; and City Foremen who turn local internet
                cafes into LAN hubs, host city qualifiers, and bring in regional tech and food
                partners.
              </p>
              <p>
                <strong className="text-neutral-950 dark:text-white">
                  Perks &amp; Pro Pathway:
                </strong>{' '}
                Selected Warriors gain direct interaction with GodLike Esports management, creators,
                and pro rosters, official platform features, early access to merchandise,
                incentivized leadership opportunities, and invitations to visit the official GodLike
                bootcamp.
              </p>
            </div>
          </div>

          <div className="order-1 overflow-hidden rounded-2xl border border-neutral-200 bg-black shadow-xl dark:border-neutral-800 lg:order-2">
            <img
              src={aboutImages.beat2Ops || '/images/about-organisers-ops.jpg'}
              alt="Tournament operations managers reviewing live brackets"
              className="aspect-[16/10] w-full object-cover" loading="lazy" decoding="async"
            />
          </div>
        </section>

        {/* Beat 3: Image Left / Text Right — Pan-India Footprint & Competitive Titles */}
        <section className="grid items-center gap-12 lg:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-black shadow-xl dark:border-neutral-800">
            <img
              src={aboutImages.beat3Arena || '/images/hero-banner.jpg'}
              alt="GodLike Warriors Pan-India Esports Arena"
              className="aspect-[16/10] w-full object-cover" loading="lazy" decoding="async"
            />
          </div>

          <div className="space-y-4">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
              Nationwide Footprint
            </span>
            <h2 className="font-display text-3xl font-black uppercase leading-tight tracking-tight text-neutral-950 dark:text-white sm:text-4xl">
              From Metros To Emerging Gaming Hubs
            </h2>
            <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
              While Indian esports often concentrates around Tier-1 cities, GodLike Warriors actively
              builds infrastructure across both major metros—<strong>Delhi, Mumbai, and Bengaluru</strong>
              —and fast-growing regional hubs including <strong>Patna, Guwahati, and Bhubaneswar</strong>.
            </p>
            <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
              Competitions span India&apos;s premier mobile and PC titles—including{' '}
              <strong>BGMI</strong>, <strong>VALORANT</strong>, <strong>Counter-Strike 2</strong>,{' '}
              <strong>Call of Duty: Mobile</strong>, and <strong>Free Fire</strong>—with dedicated
              rulesets, role structures, and verified stat tracking per game.
            </p>
          </div>
        </section>

        {/* Beat 4: Text Left / Image Right — Perks, Bootcamps & Talent Discovery */}
        <section className="grid items-center gap-12 lg:grid-cols-2">
          <div className="order-2 space-y-4 lg:order-1">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
              Community &amp; Talent Pathway
            </span>
            <h2 className="font-display text-3xl font-black uppercase leading-tight tracking-tight text-neutral-950 dark:text-white sm:text-4xl">
              Mentorship, Merch &amp; Bootcamp Access
            </h2>
            <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
              GodLike Warriors serves as a direct bridge between everyday gamers, local tournament
              organisers, and professional esports management. Standout campus managers, city
              foremen, and rising players receive spotlight features across official GodLike
              channels and broadcasts.
            </p>
            <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
              Top performers unlock early access to official GodLike merchandise drops,
              incentivized operational roles, direct sessions with pro athletes and creators, and
              invitations to experience the 25,000+ sq. ft. GodLike Esports bootcamp in Mumbai.
            </p>
          </div>

          <div className="order-1 overflow-hidden rounded-2xl border border-neutral-200 bg-black shadow-xl dark:border-neutral-800 lg:order-2">
            <img
              src={aboutImages.beat4Perks || '/images/about-stage-team.jpg'}
              alt="GodLike Warriors National Championship Stage"
              className="aspect-[16/10] w-full object-cover" loading="lazy" decoding="async"
            />
          </div>
        </section>

        {/* Redesigned Core Team & Operations Gallery */}
        <section className="space-y-8 border-t border-neutral-200 pt-16 dark:border-neutral-800">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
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

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {CORE_TEAM.map((member) => (
              <div
                key={member.name}
                className="group overflow-hidden rounded-2xl border border-neutral-200 bg-white transition-all hover:border-[#c6a15b]/70 hover:shadow-xl dark:border-neutral-800 dark:bg-black"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-black">
                  <img
                    src={aboutImages[member.key] || member.image}
                    alt={member.name}
                    className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105" loading="lazy" decoding="async"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />
                  <div className="absolute inset-x-5 bottom-4">
                    <div className="text-[11px] font-bold uppercase tracking-widest text-[#f3d383]">
                      {member.role}
                    </div>
                    <h3 className="font-display text-2xl font-black uppercase tracking-tight text-white">
                      {member.name}
                    </h3>
                  </div>
                </div>
                <div className="p-5">
                  <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                    {member.bio}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Circuit Progression & Safeguards */}
        <section className="grid gap-12 border-t border-neutral-200 pt-16 dark:border-neutral-800 lg:grid-cols-2">
          {/* Four-Stage Competition */}
          <div className="space-y-6">
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
                Competition Pathway
              </span>
              <h2 className="font-display text-3xl font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                Four-Stage Circuit
              </h2>
            </div>

            <div className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
              {STAGES.map((stage) => (
                <div key={stage.num} className="flex items-center justify-between gap-4 py-4">
                  <div className="flex items-center gap-4">
                    <span className="font-display text-2xl font-black italic text-[#c6a15b]">
                      {stage.num}
                    </span>
                    <div>
                      <div className="text-sm font-bold text-neutral-950 dark:text-white">
                        {stage.name}
                      </div>
                      <div className="text-xs text-neutral-600 dark:text-neutral-300">
                        {stage.note}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    {stage.owner}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Fair Play, Calendar & Security */}
          <div className="space-y-6">
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-[#e0b86b]">
                Platform Standards
              </span>
              <h2 className="font-display text-3xl font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                Fair Play, Sponsors &amp; Privacy
              </h2>
            </div>

            <div className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
              {GUARDRAILS.map((item) => (
                <div key={item.num} className="grid gap-2 py-4 sm:grid-cols-[44px_1fr]">
                  <span className="font-display text-2xl font-black italic text-[#c6a15b]">
                    {item.num}
                  </span>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                      {item.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQs + CTA */}
        {faqs.length > 0 ? (
          <section className="grid gap-10 border-t border-neutral-200 pt-16 dark:border-neutral-800 lg:grid-cols-[1fr_1.4fr]">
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
                href="/tournaments"
                className="gold-gradient inline-flex items-center gap-2 rounded-full px-6 py-3 text-xs font-bold uppercase tracking-widest text-white shadow transition"
              >
                Explore Tournaments
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <FaqAccordion items={faqs} />
          </section>
        ) : (
          <section className="flex flex-col items-start justify-between gap-4 border-t border-neutral-200 pt-12 dark:border-neutral-800 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <h2 className="font-display text-3xl font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                Ready To Compete?
              </h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-300">
                Browse active qualifiers and upcoming championship brackets across India.
              </p>
            </div>
            <Link
              href="/tournaments"
              className="gold-gradient inline-flex items-center gap-2 rounded-full px-6 py-3 text-xs font-bold uppercase tracking-widest text-white shadow transition"
            >
              Explore Tournaments
              <ArrowRight className="h-4 w-4" />
            </Link>
          </section>
        )}
      </div>
    </div>
  );
}

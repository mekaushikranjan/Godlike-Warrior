import Link from 'next/link';
import {
  AlertTriangle,
  Gavel,
  Lock,
  Scale,
  ShieldCheck,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { Card } from '@/components/ui/primitives';

const RULE_SECTIONS = [
  {
    icon: UserCheck,
    title: 'One Person, One Account & Genuine Identity',
    points: [
      'Every participant may hold only one account across GodLike Warriors. Duplicate accounts sharing the same email, phone number, identity proof, or in-game UID are automatically blocked.',
      'Your legal name on the platform must match your official college ID and government ID.',
      'Players under 18 years of age must record parent or guardian details and consent before entering any tournament.',
      'Only students whose college verification and game UID proofs are approved by their Campus Admin may compete.',
    ],
  },
  {
    icon: Lock,
    title: 'Teams, Captains & Roster Locks',
    points: [
      'A player may join only one team per game title and must belong to the same verified institution as that team.',
      'Every team has exactly one designated Leader (Captain) responsible for lineup roles, match-day check-in, and uploading match proof.',
      'Individual players and captains cannot self-register for official tournaments; only an approved Campus Admin submits verified squads.',
      'Once a tournament roster lock timestamp passes, starters, substitutes, and in-game UIDs are frozen and cannot be modified without formal admin intervention.',
    ],
  },
  {
    icon: Scale,
    title: 'Match-Day Proof & Four-Eyes Scoring',
    points: [
      'Captains must check in before the match deadline and submit clear post-match screenshots or clip links as proof.',
      'Campus-level qualifiers are overseen by verified Campus Admins; City, State, and National stages require Super Admin verification.',
      'Locked match scores cannot be silently edited. Any correction requires a written reason, approval from a second independent Super Admin, and permanent logging in the immutable Audit Log.',
      'Disputes must be raised within the tournament dispute window with supporting evidence.',
    ],
  },
  {
    icon: AlertTriangle,
    title: 'Anti-Cheat, Fair Play & Penalties',
    points: [
      'Zero tolerance for third-party cheats, hacks, scripts, exploit abuse, ringers, account sharing (playing on another person’s UID), or match fixing.',
      'Harassment, hate speech, doxxing, or abusive conduct in lobbies, chat, or social channels is strictly prohibited.',
      'Penalties range from formal warnings and match forfeits to full team disqualification and permanent account bans—always issued with a written reason and a formal appeal right.',
    ],
  },
  {
    icon: ShieldCheck,
    title: 'Sponsor Independence & Student-Safe Vetting',
    points: [
      'Sponsors support the ecosystem through prizes, equipment, venues, or funding—they never receive player personal data and have zero influence over entries, seeding, brackets, results, or dispute rulings.',
      'Betting, gambling, real-money gaming, tobacco, alcohol, and adult content categories are strictly barred across all tiers.',
    ],
  },
];

export default function RulesPage() {
  return (
    <div className="pb-20">
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black px-6 py-16 text-white">
        <img
          src="/images/hero-banner.jpg"
          alt="Rules and Fair Play"
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-black/45" />

        <div className="relative z-10 mx-auto max-w-5xl space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#c6a15b] px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-black">
            <Gavel className="h-3.5 w-3.5" />
            Integrity &amp; Governance
          </span>
          <h1 className="font-display text-4xl font-black italic uppercase tracking-tight sm:text-5xl">
            Rules &amp; Fair Play Code
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-neutral-200">
            Competitive standards governing player eligibility, roster locks, proof-backed scoring,
            dispute resolution, and sponsor independence across every GodLike Warriors stage.
          </p>
        </div>
      </section>

      <div className="mx-auto mt-10 max-w-5xl space-y-6 px-4">
        {RULE_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          return (
            <Card key={sec.title} className="space-y-4 p-6">
              <div className="flex items-center gap-3 border-b border-neutral-200 pb-3 dark:border-neutral-800">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#c6a15b]/15 text-[#c6a15b]">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="font-display text-2xl font-black uppercase tracking-tight">
                  {sec.title}
                </h2>
              </div>
              <ul className="space-y-2.5 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                {sec.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#c6a15b]" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}

        <Card className="flex flex-wrap items-center justify-between gap-4 border-[#c6a15b]/35 p-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-display text-xl font-black uppercase">
              <Trophy className="h-5 w-5 text-[#c6a15b]" />
              Ready to Compete Fairly?
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Review how your personal data and ID proofs are protected under our DPDP Act policy.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/privacy"
              className="rounded-xl border border-neutral-300 px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition hover:border-[#c6a15b] dark:border-neutral-700"
            >
              DPDP Data Privacy →
            </Link>
            <Link
              href="/tournaments"
              className="gold-gradient rounded-xl px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-black"
            >
              View Tournaments
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}

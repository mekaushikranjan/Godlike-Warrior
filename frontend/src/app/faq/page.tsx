import Link from 'next/link';
import { HelpCircle } from 'lucide-react';
import { API_BASE } from '@/lib/api';
import { FaqAccordion, type FaqItem } from '@/components/faq-accordion';
import { Card } from '@/components/ui/primitives';

export const dynamic = 'force-dynamic';

const DEFAULT_FAQS: FaqItem[] = [
  {
    id: 'faq-free',
    title: 'Is GodLike Warriors free for students and colleges?',
    body: 'Yes. Creating a player account, verifying student identity, forming teams, and competing in verified GodLike Warriors tournaments is completely free.',
  },
  {
    id: 'faq-enter-tournament',
    title: 'Can an individual player or team captain register directly for a tournament?',
    body: 'No. Players create accounts, upload identity proofs, add game UIDs, and join college teams. Only your institution’s verified Campus Admin can submit approved squads into tournaments after checking eligibility and parental consent for minors.',
  },
  {
    id: 'faq-campus-admin',
    title: 'How does Campus / College Admin verification work?',
    body: 'Sign in, accept the Campus Admin interest prompt, fill out your institution details, upload your College Logo, download the prefilled institutional authorisation PDF, get it signed and stamped by your Principal/Registrar, and upload it along with your Government ID and College ID. A Super Admin reviews and approves your college live.',
  },
  {
    id: 'faq-proof-privacy',
    title: 'Who can see my Aadhaar, Government ID, and College ID?',
    body: 'Your identity proofs are encrypted with AES-256-GCM and are never shown on public pages. Only you, your verified Campus Admin, and 2FA-verified Super Admins can view them, and every view is permanently audit-logged.',
  },
  {
    id: 'faq-duplicate-college',
    title: 'Can multiple people apply as Campus Admin for the same college?',
    body: 'No. Each verified institution can have only one assigned Campus Admin. If a college is already registered with a Campus Admin, duplicate applications for that college are blocked.',
  },
  {
    id: 'faq-sponsors',
    title: 'How can brands or local businesses sponsor a specific tournament?',
    body: 'Visit the Sponsors page or click "Sponsor This Tournament" on any open tournament page. No account is required—verify your contact email with an OTP, upload your logo, describe your cash or in-kind support, and track review status via your private tracking link.',
  },
];

async function getPublishedFaqs(): Promise<FaqItem[]> {
  try {
    if (!API_BASE) return [];
    const res = await fetch(`${API_BASE}/public/overview`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.faqs) ? data.faqs : [];
  } catch {
    return [];
  }
}

export default async function FaqPage() {
  const cmsFaqs = await getPublishedFaqs();
  const existingTitles = new Set(cmsFaqs.map((f) => f.title.toLowerCase()));
  const combinedFaqs = [
    ...cmsFaqs,
    ...DEFAULT_FAQS.filter((f) => !existingTitles.has(f.title.toLowerCase())),
  ];

  return (
    <div className="pb-20">
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black px-6 py-16 text-white">
        <img
          src="/images/hero-banner.jpg"
          alt="Frequently Asked Questions"
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-black/45" />

        <div className="relative z-10 mx-auto max-w-4xl space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#c6a15b] px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-black">
            <HelpCircle className="h-3.5 w-3.5" />
            Help Center
          </span>
          <h1 className="font-display text-4xl font-black italic uppercase tracking-tight sm:text-5xl">
            Frequently Asked Questions
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-neutral-200">
            Answers on student verification, team rosters, Campus Admin onboarding, encrypted
            document storage, and tournament sponsorships.
          </p>
        </div>
      </section>

      <div className="mx-auto mt-10 max-w-4xl space-y-8 px-4">
        <FaqAccordion items={combinedFaqs} />

        <Card className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="font-display text-xl font-black uppercase">Still Have Questions?</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Read our competition rules or review our DPDP data privacy commitments.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/rules"
              className="rounded-xl border border-neutral-300 px-4 py-2 text-xs font-bold uppercase tracking-wider transition hover:border-[#c6a15b] dark:border-neutral-700"
            >
              Rules &amp; Fair Play
            </Link>
            <Link
              href="/privacy"
              className="rounded-xl border border-neutral-300 px-4 py-2 text-xs font-bold uppercase tracking-wider transition hover:border-[#c6a15b] dark:border-neutral-700"
            >
              DPDP Privacy
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}

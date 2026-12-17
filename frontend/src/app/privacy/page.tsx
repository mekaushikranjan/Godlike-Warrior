import Link from 'next/link';
import { Database, EyeOff, FileKey2, Lock, ShieldCheck, UserCog } from 'lucide-react';
import { Card } from '@/components/ui/primitives';

export default function PrivacyPage() {
  return (
    <div className="pb-20">
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black px-6 py-16 text-white">
        <img
          src="/images/hero-banner.jpg"
          alt="DPDP Act and Data Privacy"
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-black/45" />

        <div className="relative z-10 mx-auto max-w-5xl space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#c6a15b] px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-black">
            <ShieldCheck className="h-3.5 w-3.5" />
            DPDP Act Aligned
          </span>
          <h1 className="font-display text-4xl font-black italic uppercase tracking-tight sm:text-5xl">
            DPDP Act &amp; Data Privacy
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-neutral-200">
            How GodLike Warriors collects, encrypts, limits, and protects student, Campus Admin,
            and sponsor data in alignment with India&apos;s Digital Personal Data Protection (DPDP)
            Act, 2023.
          </p>
        </div>
      </section>

      <div className="mx-auto mt-10 max-w-5xl space-y-8 px-4">
        {/* Public vs Private Visibility */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="space-y-3 p-6">
            <div className="flex items-center gap-2 text-[#c6a15b]">
              <Database className="h-5 w-5" />
              <h2 className="font-display text-xl font-black uppercase text-neutral-950 dark:text-white">
                Shown Publicly
              </h2>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              <li>• Display name / gamer tag and optional profile avatar</li>
              <li>• Verified college name, city, course, and academic year</li>
              <li>• Game titles, in-game roles, team roster, match stats, and rankings</li>
              <li>• Optional public creator/social links chosen by the player</li>
            </ul>
          </Card>

          <Card className="space-y-3 p-6">
            <div className="flex items-center gap-2 text-emerald-500">
              <EyeOff className="h-5 w-5" />
              <h2 className="font-display text-xl font-black uppercase text-neutral-950 dark:text-white">
                Strictly Private (Never Public)
              </h2>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              <li>• Legal full name, email address, phone number, and date of birth</li>
              <li>• College enrollment / roll number and guardian consent details</li>
              <li>• Aadhaar (masked last 4 digits), Government ID, and College ID proofs</li>
              <li>• Signed &amp; stamped institutional authorisation letters</li>
            </ul>
          </Card>
        </div>

        {/* Encryption & Storage */}
        <Card className="space-y-4 p-6">
          <div className="flex items-center gap-3 border-b border-neutral-200 pb-3 dark:border-neutral-800">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#c6a15b]/15 text-[#c6a15b]">
              <FileKey2 className="h-5 w-5" />
            </div>
            <h2 className="font-display text-2xl font-black uppercase">
              AES-256-GCM Document Vault &amp; Aadhaar Handling
            </h2>
          </div>
          <div className="space-y-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
            <p>
              Every identity document, minor guardian consent form, and institutional authorisation
              letter is encrypted server-side using <strong>AES-256-GCM</strong> with a unique random
              initialization vector and authentication tag before being written to private Cloudflare
              R2 object storage. Private documents are never given public URLs.
            </p>
            <p>
              For government identification, we recommend submitting a{' '}
              <strong>masked Aadhaar</strong> showing only the last 4 digits (or an alternate
              accepted government ID alongside your current-year College ID / bonafide certificate).
            </p>
            <p>
              Decryption is strictly restricted to the uploading user, the verified Campus Admin of
              that student&apos;s own institution, and 2FA-verified Super Admins. Every document
              access is permanently logged in the platform Audit Log with timestamp, actor, and IP.
            </p>
          </div>
        </Card>

        {/* Admin 2FA & Sponsor Data */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="space-y-3 p-6">
            <div className="flex items-center gap-2 text-[#c6a15b]">
              <Lock className="h-5 w-5" />
              <h3 className="font-display text-xl font-black uppercase">
                Mandatory Admin 2FA &amp; Isolation
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              Two-factor authentication (TOTP) is mandatory for active Super Admins and approved
              Campus Admins before viewing proofs or managing entries. Campus Admins are strictly
              isolated to their own institution&apos;s records.
            </p>
          </Card>

          <Card className="space-y-3 p-6">
            <div className="flex items-center gap-2 text-[#c6a15b]">
              <UserCog className="h-5 w-5" />
              <h3 className="font-display text-xl font-black uppercase">
                Your Rights Under DPDP Act
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              Participants can view and update their profile data, manage notification preferences,
              withdraw consent, or request account and document deletion (subject to mandatory
              fair-play and legal retention rules). Sponsors only ever receive aggregate event metrics.
            </p>
          </Card>
        </div>

        <div className="flex flex-wrap justify-between gap-3 pt-2">
          <Link
            href="/rules"
            className="rounded-xl border border-neutral-300 px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition hover:border-[#c6a15b] dark:border-neutral-700"
          >
            ← Rules &amp; Fair Play
          </Link>
          <Link
            href="/faq"
            className="gold-gradient rounded-xl px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-black"
          >
            Read Frequently Asked Questions →
          </Link>
        </div>
      </div>
    </div>
  );
}

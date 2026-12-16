import Link from 'next/link';
import { Orbitron } from 'next/font/google';
import { Instagram, Youtube, ShieldCheck, MapPin } from 'lucide-react';

const footerDisplayFont = Orbitron({
  subsets: ['latin'],
  weight: '900',
});

function XIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function DiscordIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

const CIRCUIT_LINKS = [
  { label: 'Tournaments', href: '/tournaments' },
  { label: 'Official Games', href: '/games' },
  { label: 'About Circuit', href: '/about' },
  { label: 'Player Dashboard', href: '/dashboard' },
  { label: 'Player Profile', href: '/profile' },
  { label: 'Campus Admin Application', href: '/apply-campus-admin' },
];

const GOVERNANCE_LINKS = [
  { label: 'Rules & Fair Play', href: '/about#guardrails' },
  { label: 'Competition Pathway', href: '/about#pathway' },
  { label: 'DPDP Act & Data Privacy', href: '/about#guardrails' },
  { label: 'Frequently Asked Questions', href: '/about#faq' },
  { label: 'Super Admin Console', href: '/super-admin' },
];

export function Footer() {
  return (
    <footer className="relative mt-auto overflow-hidden border-t border-neutral-800 bg-[#0a0a0c] text-neutral-300 dark:bg-black">
      {/* Top metallic gold accent line */}
      <div className="relative z-10 h-[3px] w-full bg-gradient-to-r from-[#8b5e1a] via-[#f3d383] to-[#c6a15b]" />

      {/* Dark metallic sweeping ribbon backdrop (matching login/signup) */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-60"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="footerRibbon1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#18181b" />
            <stop offset="45%" stopColor="#52525b" />
            <stop offset="100%" stopColor="#09090b" />
          </linearGradient>
          <linearGradient id="footerRibbon2" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#27272a" />
            <stop offset="50%" stopColor="#71717a" />
            <stop offset="100%" stopColor="#09090b" />
          </linearGradient>
        </defs>
        <path
          d="M-120,640 C280,220 820,40 1560,260"
          fill="none"
          stroke="url(#footerRibbon1)"
          strokeWidth="90"
          opacity="0.45"
        />
        <path
          d="M-140,780 C340,340 880,140 1580,380"
          fill="none"
          stroke="url(#footerRibbon2)"
          strokeWidth="55"
          opacity="0.55"
        />
        <path
          d="M-80,920 C420,460 960,260 1600,520"
          fill="none"
          stroke="url(#footerRibbon1)"
          strokeWidth="70"
          opacity="0.35"
        />
      </svg>

      <div className="relative z-10 mx-auto max-w-7xl px-6 py-14 sm:px-8 lg:py-16">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
          {/* Navigation & Governance Columns */}
          <div className="grid gap-8 sm:grid-cols-2 lg:col-span-6">
            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#c6a15b]">
                Circuit
              </div>
              <ul className="space-y-2.5">
                {CIRCUIT_LINKS.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="text-xs font-semibold uppercase tracking-wider text-neutral-300 transition hover:text-[#f3d383]"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#c6a15b]">
                Integrity &amp; Governance
              </div>
              <ul className="space-y-2.5">
                {GOVERNANCE_LINKS.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="text-xs font-semibold uppercase tracking-wider text-neutral-300 transition hover:text-[#f3d383]"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right Brand Showcase (2-line stacked white geometric display) */}
          <div className="flex flex-col items-start gap-3 lg:col-span-6 lg:items-end lg:text-right">
            <div>
              <div
                className={`${footerDisplayFont.className} flex -skew-x-12 flex-col text-4xl font-black uppercase leading-[0.92] tracking-[0.03em] text-white [-webkit-text-stroke:1.2px_#ffffff] sm:text-5xl lg:text-6xl`}
              >
                <span>GODLIKE</span>
                <span>WARRIORS</span>
              </div>
              <div className="mt-2.5 text-xs font-bold uppercase tracking-[0.28em] text-[#c6a15b]">
                India&apos;s Esports Circuit
              </div>
            </div>

            <p className="max-w-md text-xs leading-relaxed text-neutral-400">
              Built by GodLike Esports to empower campus leaders, city LAN hubs, and verified
              student competitors across India.
            </p>
          </div>
        </div>

        {/* Bottom Metadata & Social Strip */}
        <div className="mt-12 flex flex-col gap-6 border-t border-neutral-800/90 pt-8 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
            <span>&copy; {new Date().getFullYear()} GodLike Warriors. All Rights Reserved.</span>
            <span className="inline-flex items-center gap-1.5 text-neutral-500">
              <ShieldCheck className="h-3.5 w-3.5 text-[#c6a15b]" />
              DPDP Act Aligned
            </span>
            <span className="inline-flex items-center gap-1.5 text-neutral-500">
              <MapPin className="h-3.5 w-3.5 text-[#c6a15b]" />
              Mumbai &bull; Pan-India
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-500">
              Connect
            </span>
            <div className="flex items-center gap-2">
              {[
                { label: 'Instagram', icon: Instagram, href: 'https://www.instagram.com/godlike.warriors/' },
                { label: 'YouTube', icon: Youtube, href: 'https://www.youtube.com/@GodLikeWarriors0' },
                { label: 'X', icon: XIcon, href: 'https://x.com/GodLikeWarriors' },
                { label: 'Discord', icon: DiscordIcon, href: 'https://discord.gg/Pum9J6eHS7' },
              ].map((s) => {
                const Icon = s.icon;
                return (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={s.label}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-800 bg-neutral-950 text-neutral-300 transition hover:border-[#c6a15b]/60 hover:text-[#f3d383]"
                  >
                    <Icon className="h-4 w-4" />
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

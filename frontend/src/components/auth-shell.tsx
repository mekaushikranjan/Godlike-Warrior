'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 flex h-dvh w-full flex-col items-center justify-center overflow-hidden overscroll-none bg-[#0a0a0c] px-4 py-3 sm:py-6 dark:bg-black">
      {/* Dark metallic sweeping ribbon backdrop */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-60"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ribbon1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#18181b" />
            <stop offset="45%" stopColor="#52525b" />
            <stop offset="100%" stopColor="#09090b" />
          </linearGradient>
          <linearGradient id="ribbon2" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#27272a" />
            <stop offset="50%" stopColor="#71717a" />
            <stop offset="100%" stopColor="#09090b" />
          </linearGradient>
        </defs>
        <path
          d="M-120,640 C280,220 820,40 1560,260"
          fill="none"
          stroke="url(#ribbon1)"
          strokeWidth="90"
          opacity="0.45"
        />
        <path
          d="M-140,780 C340,340 880,140 1580,380"
          fill="none"
          stroke="url(#ribbon2)"
          strokeWidth="55"
          opacity="0.55"
        />
        <path
          d="M-80,920 C420,460 960,260 1600,520"
          fill="none"
          stroke="url(#ribbon1)"
          strokeWidth="70"
          opacity="0.35"
        />
      </svg>

      <Link
        href="/"
        className="fixed left-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-lg border border-neutral-800 bg-black/80 px-2.5 py-1.5 text-[11px] font-semibold text-neutral-200 backdrop-blur transition hover:bg-neutral-900 hover:text-white sm:left-5 sm:top-5 sm:px-3 sm:py-2 sm:text-xs"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Home
      </Link>

      <div className="relative z-10 max-h-[calc(100dvh-4.5rem)] w-full max-w-[480px] overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-5 text-neutral-950 shadow-2xl dark:border-neutral-800 dark:bg-black dark:text-white sm:max-h-none sm:overflow-visible sm:p-8">
        <div className="mb-3 flex justify-center sm:mb-4">
          <img
            src="/images/logo.jpg"
            alt="Godlike Warriors Logo"
            className="h-12 w-12 rounded-xl bg-black p-1 object-contain sm:h-16 sm:w-16" decoding="async"
          />
        </div>
        {children}
      </div>
    </div>
  );
}

export function GoogleMark() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.805 10.023h-9.76v3.954h5.617c-.242 1.298-.98 2.398-2.088 3.133v2.605h3.375c1.976-1.819 3.113-4.5 3.113-7.688 0-.672-.06-1.33-.257-2.004Z"
      />
      <path
        fill="currentColor"
        d="M12.045 22c2.755 0 5.068-.91 6.757-2.467l-3.375-2.605c-.91.613-2.08.98-3.382.98-2.602 0-4.805-1.756-5.593-4.117H2.967v2.685C4.647 19.812 8.08 22 12.045 22Z"
      />
      <path
        fill="currentColor"
        d="M6.452 13.791a5.96 5.96 0 0 1 0-3.582V7.524H2.967a9.99 9.99 0 0 0 0 8.952l3.485-2.685Z"
      />
      <path
        fill="currentColor"
        d="M12.045 6.092c1.498 0 2.842.515 3.902 1.526l2.922-2.922C17.105 3.046 14.792 2 12.045 2 8.08 2 4.647 4.188 2.967 7.524l3.485 2.685c.788-2.361 2.991-4.117 5.593-4.117Z"
      />
    </svg>
  );
}

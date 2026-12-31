'use client';

import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { ensureGsapPlugins, gsap, useGSAP, ScrollTrigger, CustomEase } from '@/lib/gsap';

export function GsapUserEffects() {
  const pathname = usePathname();
  const isSuperAdmin = pathname.startsWith('/super-admin');

  useGSAP(
    () => {
      if (isSuperAdmin || typeof window === 'undefined') return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      ensureGsapPlugins();
      CustomEase.create('gwEase', '0.22, 1, 0.36, 1');

      const mainEl = document.querySelector('main');
      if (!mainEl) return;

      const sections = gsap.utils.toArray<HTMLElement>('main section');
      if (sections.length === 0) return;

      // Hero / top section entrance animation
      const hero = sections[0];
      const heroTargets = hero.querySelectorAll('h1, p, a, button, span.rounded-md');
      if (heroTargets.length > 0) {
        gsap.from(heroTargets, {
          y: 18,
          opacity: 0,
          duration: 0.6,
          stagger: 0.06,
          ease: 'gwEase',
          clearProps: 'transform,opacity',
        });
      }

      // Scroll-triggered reveals for sections below the fold
      sections.slice(1).forEach((sec) => {
        const rect = sec.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.92) return;

        gsap.from(sec, {
          y: 22,
          opacity: 0,
          duration: 0.6,
          ease: 'gwEase',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: sec,
            start: 'top 90%',
            once: true,
          },
        });
      });

      ScrollTrigger.refresh();
    },
    { dependencies: [pathname, isSuperAdmin], revertOnUpdate: true }
  );

  // Smooth anchor scrolling using GSAP ScrollToPlugin on user-side pages
  useEffect(() => {
    if (isSuperAdmin || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    ensureGsapPlugins();

    function handleAnchorClick(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a[href^="#"]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const hash = anchor.getAttribute('href');
      if (!hash || hash === '#') return;
      const dest = document.querySelector(hash);
      if (!dest) return;

      e.preventDefault();
      gsap.to(window, {
        duration: 0.75,
        scrollTo: { y: dest, offsetY: 16 },
        ease: 'power3.inOut',
      });
    }

    document.addEventListener('click', handleAnchorClick);
    return () => document.removeEventListener('click', handleAnchorClick);
  }, [isSuperAdmin]);

  return null;
}

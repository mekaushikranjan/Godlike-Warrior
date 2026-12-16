'use client';

import React from 'react';
import { Building2, CheckCircle2, X } from 'lucide-react';
import { Button } from './ui/primitives';

export function CampusAdminInterestModal({
  open,
  onClose,
  onAccept,
}: {
  open: boolean;
  onClose: () => void;
  onAccept: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="campus-admin-modal-title"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-2xl dark:border-neutral-800 dark:bg-black">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close popup"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="space-y-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#c6a15b]/15 text-[#c6a15b]">
            <Building2 className="h-5 w-5" />
          </div>

          <div className="space-y-1.5">
            <h2
              id="campus-admin-modal-title"
              className="font-display text-2xl font-black uppercase tracking-tight text-neutral-950 dark:text-white"
            >
              Interested in Campus Admin?
            </h2>
            <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              Campus Admins represent their institution on GodLike Warriors and manage student
              eligibility for official college tournaments.
            </p>
          </div>

          <ul className="space-y-2 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-xs text-neutral-700 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-300">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#c6a15b]" />
              <span>Verify bonafide student IDs and manage rosters for your college.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#c6a15b]" />
              <span>
                Requires an official authorisation letter signed &amp; stamped by your institution,
                alongside Govt and College ID proofs.
              </span>
            </li>
          </ul>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <Button type="button" variant="outline" onClick={onClose}>
              Not Now
            </Button>
            <Button
              type="button"
              onClick={onAccept}
              className="gold-gradient text-black font-bold"
            >
              Accept &amp; Show Application
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

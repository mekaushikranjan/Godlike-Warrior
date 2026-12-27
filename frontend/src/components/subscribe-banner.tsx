'use client';

import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';

export function SubscribeBanner() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubscribe(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ message?: string }>('/public/subscribe', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMsg(
        res.message || 'Subscribed! You will receive tournament updates and schedules in your inbox.'
      );
      setEmail('');
      setOpen(false);
    } catch (error: any) {
      setErr(error.message || 'Unable to subscribe right now.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 -mt-8 relative z-20">
      <div className="rounded-2xl border border-neutral-200 bg-white px-6 py-5 shadow-lg dark:border-neutral-800 dark:bg-black">
        <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-neutral-950 dark:text-white">
              DON&apos;T MISS A THING!
            </h2>
            <p className="text-sm text-neutral-700 dark:text-neutral-200">
              Get our latest season schedules, qualifier dates, and tournament updates directly to your inbox.
            </p>
          </div>

          {!open ? (
            <button
              type="button"
              onClick={() => {
                setMsg(null);
                setErr(null);
                setOpen(true);
              }}
              className="gold-gradient shrink-0 rounded-lg px-6 py-3 text-xs font-bold uppercase tracking-wider text-black shadow transition-all cursor-pointer"
            >
              SUBSCRIBE NOW
            </button>
          ) : (
            <form onSubmit={handleSubscribe} className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
              <input
                type="email"
                required
                placeholder="you@college.edu.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 focus:border-amber-600 focus:outline-none dark:border-neutral-700 dark:bg-black dark:text-white dark:placeholder:text-neutral-400"
              />
              <button
                type="submit"
                disabled={loading}
                className="gold-gradient shrink-0 rounded-lg px-5 py-2 text-xs font-bold uppercase tracking-wider text-black cursor-pointer disabled:opacity-50"
              >
                {loading ? 'Sending...' : 'Confirm'}
              </button>
            </form>
          )}
        </div>

        {msg && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
            <span>{msg}</span>
          </div>
        )}
        {err && <p className="mt-2 text-xs font-medium text-rose-500">{err}</p>}
      </div>
    </div>
  );
}

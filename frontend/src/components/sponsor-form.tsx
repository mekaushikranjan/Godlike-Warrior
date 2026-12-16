'use client';

import React, { useState } from 'react';
import { apiFetch } from '@/lib/api';
import { formatEnumLabel } from '@/lib/format';
import { Button, Card, Input, Select, Textarea } from './ui/primitives';

export function SponsorInquiryForm({ tournaments }: { tournaments: any[] }) {
  const [form, setForm] = useState({
    companyName: '',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    tier: 'PARTNER',
    tournamentId: '',
    notes: '',
  });
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setStatus(null);
    try {
      await apiFetch('/public/sponsors/apply', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          tournamentId: form.tournamentId || null,
        }),
      });
      setStatus({
        type: 'ok',
        msg: 'Sponsor inquiry submitted! Super Admins have been notified.',
      });
      setForm({
        companyName: '',
        contactName: '',
        contactEmail: '',
        contactPhone: '',
        tier: 'PARTNER',
        tournamentId: '',
        notes: '',
      });
    } catch (err: any) {
      setStatus({ type: 'err', msg: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div id="sponsor-form">
      <Card>
        <h3 className="text-lg font-semibold">Sponsor a Tournament</h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Protected by Cloudflare Turnstile &amp; rate limiting. Vetting rules apply (no betting, gambling,
          tobacco, alcohol, or adult content). Inquiries go directly to Super Admin review.
        </p>
      <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-2">
        <Input
          required
          placeholder="Company / Brand Name"
          value={form.companyName}
          onChange={(e) => setForm({ ...form, companyName: e.target.value })}
        />
        <Input
          required
          placeholder="Contact Name"
          value={form.contactName}
          onChange={(e) => setForm({ ...form, contactName: e.target.value })}
        />
        <Input
          required
          type="email"
          placeholder="Work Email"
          value={form.contactEmail}
          onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
        />
        <Input
          required
          placeholder="Phone (+91...)"
          value={form.contactPhone}
          onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
        />
        <Select value={form.tier} onChange={(e) => setForm({ ...form, tier: e.target.value })}>
          <option value="TITLE">Title Sponsor</option>
          <option value="GOLD">Gold Tier</option>
          <option value="SILVER">Silver Tier</option>
          <option value="PARTNER">Official Partner</option>
        </Select>
        <Select
          value={form.tournamentId}
          onChange={(e) => setForm({ ...form, tournamentId: e.target.value })}
        >
          <option value="">All Season / Platform-wide</option>
          {tournaments
            .filter((t) => t.sponsorOpen)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({formatEnumLabel(t.level)})
              </option>
            ))}
        </Select>
        <Textarea
          className="sm:col-span-2"
          rows={3}
          placeholder="Sponsorship goals, booth or digital placement notes..."
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />
        <div className="sm:col-span-2 flex items-center justify-between gap-4">
          {status && (
            <span
              className={`text-xs ${status.type === 'ok' ? 'text-emerald-600' : 'text-rose-600'}`}
            >
              {status.msg}
            </span>
          )}
          <Button type="submit" disabled={submitting} className="ml-auto">
            {submitting ? 'Submitting...' : 'Submit Sponsor Application'}
          </Button>
        </div>
      </form>
      </Card>
    </div>
  );
}

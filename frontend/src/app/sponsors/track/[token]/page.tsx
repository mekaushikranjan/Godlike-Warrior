'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { DetailPageSkeleton } from '@/components/ui/skeleton';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  FileSignature,
  MessageSquare,
  Upload,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatEnumLabel } from '@/lib/format';
import { Badge, Button, Card, Input, Textarea, statusTone } from '@/components/ui/primitives';

export default function SponsorTrackerPage() {
  const params = useParams<{ token: string }>();
  const [app, setApp] = useState<any>(null);
  const [reply, setReply] = useState('');
  const [signerName, setSignerName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    apiFetch<{ application: any }>(`/public/sponsors/track/${params.token}`)
      .then((d) => setApp(d.application))
      .catch((e) => setErr(e.message));
  }, [params.token]);

  useEffect(() => {
    load();
  }, [load]);

  async function sendUpdate(payload: Record<string, any>, successMsg: string) {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      await apiFetch(`/public/sponsors/track/${params.token}/respond`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setMsg(successMsg);
      setReply('');
      load();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function uploadUpdatedLogo(file: File | undefined) {
    if (!file) return;
    setErr(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const uploaded = await apiFetch<{ url: string }>('/public/sponsors/upload', {
        method: 'POST',
        body: fd,
      });
      await sendUpdate({ logoUrl: uploaded.url }, 'Updated brand logo uploaded.');
    } catch (e: any) {
      setErr(e.message);
    }
  }

  if (!app) {
    if (err) {
      return (
        <div className="mx-auto max-w-3xl p-10 text-sm text-rose-500">
          {err}
        </div>
      );
    }
    return <DetailPageSkeleton />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 pb-20">
      <Link
        href="/sponsors"
        className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-neutral-500 hover:text-[#c6a15b]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Sponsors
      </Link>

      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            {app.logoUrl && (
              <img
                src={app.logoUrl}
                alt={app.companyName}
                className="h-14 w-20 rounded-xl border border-neutral-200 bg-black p-1 object-contain dark:border-neutral-800" loading="lazy" decoding="async"
              />
            )}
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
                Sponsor Application Tracker
              </div>
              <h1 className="font-display text-3xl font-black uppercase">{app.companyName}</h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {app.tournament ? app.tournament.name : 'Season / Platform-wide'} •{' '}
                {formatEnumLabel(app.tier)} • {formatEnumLabel(app.supportType)}
              </p>
            </div>
          </div>
          <Badge tone={statusTone(app.status)}>{formatEnumLabel(app.status)}</Badge>
        </div>

        {app.reviewReason && (
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs dark:border-neutral-800 dark:bg-neutral-950">
            <strong>Reviewer Note:</strong> {app.reviewReason}
          </div>
        )}
      </Card>

      {msg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-600 dark:text-emerald-300">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-600 dark:text-rose-300">
          {err}
        </div>
      )}

      {/* Live Reach & Analytics */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs text-neutral-500">
            <BarChart3 className="h-4 w-4 text-[#c6a15b]" />
            Impressions
          </div>
          <div className="mt-1 font-display text-3xl font-black">{app.impressionsCount}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-neutral-500">Outbound Clicks</div>
          <div className="mt-1 font-display text-3xl font-black">{app.clicksCount}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-neutral-500">Delivery Status</div>
          <div className="mt-1 font-display text-2xl font-black uppercase">
            {formatEnumLabel(app.deliveryStatus || 'PENDING')}
          </div>
        </Card>
      </div>

      {/* Reviewer Questions */}
      <Card className="space-y-4 p-6">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-[#c6a15b]" />
          <h2 className="font-display text-xl font-black uppercase">Reviewer Q&amp;A</h2>
        </div>
        {app.reviewerQuestion ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
            <strong>Question from Reviewer:</strong> {app.reviewerQuestion}
          </div>
        ) : (
          <p className="text-xs text-neutral-500">No open questions from reviewers right now.</p>
        )}
        <div className="space-y-2">
          <Textarea
            rows={2}
            placeholder="Write a reply or additional offer details for the review team..."
            value={reply}
            onChange={(e) => setReply(e.target.value)}
          />
          <Button
            size="sm"
            disabled={busy || !reply.trim()}
            onClick={() => sendUpdate({ applicantReply: reply }, 'Reply sent to reviewers.')}
          >
            Send Reply
          </Button>
        </div>
      </Card>

      {/* Digital Agreement & Assets */}
      <div className="grid gap-6 sm:grid-cols-2">
        <Card className="space-y-3 p-6">
          <div className="flex items-center gap-2">
            <FileSignature className="h-5 w-5 text-[#c6a15b]" />
            <h2 className="font-display text-xl font-black uppercase">Digital Agreement</h2>
          </div>
          {app.agreementSignedAt ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-600 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Signed by <strong>{app.agreementSignerName}</strong> on{' '}
              {new Date(app.agreementSignedAt).toLocaleDateString()}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Once approved, sign below to accept sponsorship deliverables, conduct independence,
                and aggregate-only data rules.
              </p>
              <Input
                placeholder="Authorized Signatory Full Name"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
              />
              <Button
                size="sm"
                disabled={busy || signerName.trim().length < 2}
                onClick={() =>
                  sendUpdate(
                    { signAgreement: true, agreementSignerName: signerName },
                    'Agreement digitally signed.'
                  )
                }
              >
                Sign Agreement
              </Button>
            </div>
          )}
        </Card>

        <Card className="space-y-3 p-6">
          <h2 className="font-display text-xl font-black uppercase">Update Brand Logo</h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Upload high-resolution PNG, SVG, or WebP logo artwork for tournament placements.
          </p>
          <label className="inline-flex h-10 items-center gap-2 rounded-lg border border-dashed border-neutral-300 px-4 text-xs font-semibold transition hover:border-[#c6a15b] dark:border-neutral-700 cursor-pointer">
            <Upload className="h-4 w-4 text-[#c6a15b]" />
            <span>Upload New Logo</span>
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.svg"
              onChange={(e) => uploadUpdatedLogo(e.target.files?.[0])}
              className="hidden"
            />
          </label>
        </Card>
      </div>
    </div>
  );
}

'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  MailCheck,
  MapPin,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatDateRange, formatEnumLabel } from '@/lib/format';
import { Badge, Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';

const LABEL_CLASS =
  'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400';

function SponsorApplyContent() {
  const searchParams = useSearchParams();
  const initialTournamentId = searchParams.get('tournamentId') || '';

  const [tournaments, setTournaments] = useState<any[]>([]);
  const [form, setForm] = useState({
    companyName: '',
    applicantType: 'COMPANY',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    websiteUrl: '',
    scope: initialTournamentId ? 'SINGLE_TOURNAMENT' : 'SINGLE_TOURNAMENT',
    tournamentId: initialTournamentId,
    tier: 'PARTNER',
    supportType: 'CASH',
    offerDescription: '',
    estimatedValueInr: '',
    requestedBenefits: '',
    logoUrl: '',
    brandGuidelinesUrl: '',
    notes: '',
    otpCode: '',
    acceptedPolicy: false,
  });

  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{ trackingToken: string; trackerPath: string } | null>(
    null
  );

  useEffect(() => {
    apiFetch<{ tournaments: any[] }>('/public/overview')
      .then((d) => setTournaments(d.tournaments || []))
      .catch(() => {});
  }, []);

  const selectedTournament = useMemo(
    () => tournaments.find((t) => t.id === form.tournamentId) || null,
    [tournaments, form.tournamentId]
  );

  async function sendEmailOtp() {
    setError(null);
    if (!form.contactEmail.includes('@')) {
      setError('Enter a valid contact email before requesting verification code.');
      return;
    }
    setSendingOtp(true);
    try {
      await apiFetch('/public/sponsors/otp', {
        method: 'POST',
        body: JSON.stringify({ email: form.contactEmail }),
      });
      setOtpSent(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSendingOtp(false);
    }
  }

  async function uploadAsset(field: 'logoUrl' | 'brandGuidelinesUrl', file: File | undefined) {
    if (!file) return;
    setError(null);
    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch<{ url: string }>('/public/sponsors/upload', {
        method: 'POST',
        body: fd,
      });
      setForm((prev) => ({ ...prev, [field]: res.url }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setUploadingLogo(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.logoUrl) {
      setError('Please upload your organization/brand logo.');
      return;
    }
    if (!form.otpCode.trim()) {
      setError('Please verify your contact email with the 6-digit OTP code.');
      return;
    }
    if (!form.acceptedPolicy) {
      setError('Please accept the Sponsor Terms & Student-Safe Content Policy.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ application: { trackingToken: string; trackerPath: string } }>(
        '/public/sponsors/apply',
        {
          method: 'POST',
          body: JSON.stringify({
            ...form,
            tournamentId: form.tournamentId || null,
            estimatedValueInr: form.estimatedValueInr ? Number(form.estimatedValueInr) : null,
          }),
        }
      );
      setSubmitted(res.application);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <Card className="space-y-5 p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-500">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="font-display text-3xl font-black uppercase">
            Sponsor Application Submitted
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            We have sent a confirmation email with your private tracking link. Use it anytime to
            check status, answer reviewer questions, upload final assets, or sign the agreement.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link href={submitted.trackerPath}>
              <Button className="gold-gradient text-black font-bold">
                Open Application Tracker
              </Button>
            </Link>
            <Link href="/sponsors">
              <Button variant="outline">Back to Sponsors</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="pb-20">
      <section className="border-b border-neutral-800 bg-black px-6 py-12 text-white">
        <div className="mx-auto flex max-w-4xl flex-col gap-3">
          <Link
            href={selectedTournament ? `/tournaments/${selectedTournament.id}` : '/sponsors'}
            className="inline-flex w-fit items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-neutral-300 hover:text-[#f3d383]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {selectedTournament ? 'Back to Tournament' : 'All Sponsors'}
          </Link>
          <h1 className="font-display text-4xl font-black italic uppercase tracking-tight">
            Sponsor Application
          </h1>
          <p className="max-w-2xl text-xs leading-relaxed text-neutral-300 sm:text-sm">
            Apply to support a specific tournament, regional level, game, or full season. Every
            application is reviewed by platform staff for student-safe compliance.
          </p>
        </div>
      </section>

      <div className="mx-auto mt-8 max-w-4xl space-y-6 px-4">
        {selectedTournament && (
          <Card className="flex flex-wrap items-center justify-between gap-4 border-[#c6a15b]/40 p-5">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
                Selected Tournament
              </div>
              <div className="font-display text-2xl font-black uppercase">
                {selectedTournament.name}
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-500 dark:text-neutral-400">
                <span>{selectedTournament.game?.name}</span>
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5 text-[#c6a15b]" />
                  {formatDateRange(selectedTournament.startDate, selectedTournament.endDate)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#c6a15b]" />
                  {formatEnumLabel(selectedTournament.venueOrOnline)}
                </span>
              </div>
            </div>
            <Badge tone="gold">{formatEnumLabel(selectedTournament.level)}</Badge>
          </Card>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-600 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <Card className="space-y-6 p-6">
            {/* Applicant Info */}
            <div className="space-y-4">
              <h2 className="font-display text-xl font-black uppercase">
                1. Organization &amp; Contact
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={LABEL_CLASS}>Organization or Individual Name *</label>
                  <Input
                    required
                    placeholder="e.g. HyperX India / Local Cafe"
                    value={form.companyName}
                    onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Applicant Type *</label>
                  <Select
                    value={form.applicantType}
                    onChange={(e) => setForm({ ...form, applicantType: e.target.value })}
                  >
                    <option value="COMPANY">Company / Brand</option>
                    <option value="STARTUP">Startup</option>
                    <option value="LOCAL_BUSINESS">Local Business / Cafe / LAN Center</option>
                    <option value="ALUMNI">Alumni</option>
                    <option value="INDIVIDUAL">Individual</option>
                    <option value="COLLEGE_BODY">College Body</option>
                  </Select>
                </div>
                <div>
                  <label className={LABEL_CLASS}>Contact Person *</label>
                  <Input
                    required
                    placeholder="Full name"
                    value={form.contactName}
                    onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Contact Phone *</label>
                  <Input
                    required
                    placeholder="+91 98XXXXXXXX"
                    value={form.contactPhone}
                    onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2 space-y-2">
                  <label className={LABEL_CLASS}>Contact Email &amp; Verification *</label>
                  <div className="grid gap-2.5 sm:grid-cols-12 sm:items-center">
                    <div className="sm:col-span-6">
                      <Input
                        required
                        type="email"
                        placeholder="partnerships@brand.com"
                        value={form.contactEmail}
                        onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={sendingOtp}
                        onClick={sendEmailOtp}
                        className="h-10 w-full justify-center whitespace-nowrap"
                      >
                        <MailCheck className="h-4 w-4 shrink-0" />
                        <span>{sendingOtp ? 'Sending...' : otpSent ? 'Resend Code' : 'Send Code'}</span>
                      </Button>
                    </div>
                    <div className="sm:col-span-3">
                      <Input
                        required
                        maxLength={6}
                        placeholder="6-digit OTP"
                        className="text-center font-mono tracking-widest"
                        value={form.otpCode}
                        onChange={(e) => setForm({ ...form, otpCode: e.target.value })}
                      />
                    </div>
                  </div>
                  {otpSent && (
                    <p className="text-xs font-medium text-emerald-500">
                      Verification code sent to {form.contactEmail}. Check your inbox.
                    </p>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <label className={LABEL_CLASS}>Official Website / Social URL</label>
                  <Input
                    placeholder="https://brand.com"
                    value={form.websiteUrl}
                    onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })}
                  />
                </div>
              </div>
            </div>

            {/* Scope & Offer */}
            <div className="space-y-4 border-t border-neutral-200 pt-6 dark:border-neutral-800">
              <h2 className="font-display text-xl font-black uppercase">
                2. Sponsorship Scope &amp; Offer
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={LABEL_CLASS}>Scope *</label>
                  <Select
                    value={form.scope}
                    onChange={(e) => setForm({ ...form, scope: e.target.value })}
                  >
                    <option value="SINGLE_TOURNAMENT">One Specific Tournament</option>
                    <option value="MULTI_TOURNAMENT">Multiple Tournaments</option>
                    <option value="LEVEL">Full Level (Campus / City / State)</option>
                    <option value="GAME">Single Game Across Season</option>
                    <option value="SEASON">Entire Season</option>
                  </Select>
                </div>
                <div>
                  <label className={LABEL_CLASS}>Tournament (if applicable)</label>
                  <Select
                    value={form.tournamentId}
                    onChange={(e) => setForm({ ...form, tournamentId: e.target.value })}
                  >
                    <option value="">Platform-wide / General Scope</option>
                    {tournaments
                      .filter((t) => t.sponsorOpen || t.id === initialTournamentId)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({formatEnumLabel(t.level)})
                        </option>
                      ))}
                  </Select>
                </div>
                <div>
                  <label className={LABEL_CLASS}>Tier of Interest *</label>
                  <Select
                    value={form.tier}
                    onChange={(e) => setForm({ ...form, tier: e.target.value })}
                  >
                    <option value="TITLE">Title Sponsor</option>
                    <option value="GOLD">Gold Sponsor</option>
                    <option value="SILVER">Silver Sponsor</option>
                    <option value="PARTNER">Prize / Community Partner</option>
                  </Select>
                </div>
                <div>
                  <label className={LABEL_CLASS}>Type of Support *</label>
                  <Select
                    value={form.supportType}
                    onChange={(e) => setForm({ ...form, supportType: e.target.value })}
                  >
                    <option value="CASH">Cash / Prize Pool Contribution</option>
                    <option value="PRIZES_IN_KIND">Prizes in Kind (Gear / Vouchers)</option>
                    <option value="EQUIPMENT">Equipment (PCs / Monitors / Peripherals)</option>
                    <option value="VENUE_SERVICES">Venue, Internet &amp; Refreshments</option>
                    <option value="MEDIA_TALENT">Media, Streaming &amp; Shoutcasters</option>
                    <option value="PROMOTION">Promotion &amp; Social Reach</option>
                    <option value="TRAVEL_STAY">Finalists Travel &amp; Stay</option>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <label className={LABEL_CLASS}>Description of Offer *</label>
                  <Textarea
                    required
                    rows={3}
                    placeholder="Describe your contribution (amount, gear, services, or deliverables)..."
                    value={form.offerDescription}
                    onChange={(e) => setForm({ ...form, offerDescription: e.target.value })}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Estimated Value (INR, Optional)</label>
                  <Input
                    type="number"
                    min={0}
                    placeholder="e.g. 50000"
                    value={form.estimatedValueInr}
                    onChange={(e) => setForm({ ...form, estimatedValueInr: e.target.value })}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Requested Benefits / Placements</label>
                  <Input
                    placeholder="Banner, shoutouts, booth, certificates..."
                    value={form.requestedBenefits}
                    onChange={(e) => setForm({ ...form, requestedBenefits: e.target.value })}
                  />
                </div>
              </div>
            </div>

            {/* Brand Assets */}
            <div className="space-y-4 border-t border-neutral-200 pt-6 dark:border-neutral-800">
              <h2 className="font-display text-xl font-black uppercase">3. Brand Assets</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={LABEL_CLASS}>Brand Logo * (PNG / JPG / SVG)</label>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex h-10 items-center gap-2 rounded-lg border border-dashed border-neutral-300 px-3.5 text-xs font-semibold transition hover:border-[#c6a15b] dark:border-neutral-700 cursor-pointer">
                      <Upload className="h-3.5 w-3.5 text-[#c6a15b]" />
                      <span>
                        {uploadingLogo ? 'Uploading...' : form.logoUrl ? 'Change Logo' : 'Upload Logo'}
                      </span>
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp,.svg"
                        onChange={(e) => uploadAsset('logoUrl', e.target.files?.[0])}
                        className="hidden"
                      />
                    </label>
                    {form.logoUrl && (
                      <img
                        src={form.logoUrl}
                        alt="Logo preview"
                        className="h-10 w-16 rounded-lg border border-neutral-200 bg-black p-1 object-contain dark:border-neutral-800" loading="lazy" decoding="async"
                      />
                    )}
                  </div>
                </div>
                <div>
                  <label className={LABEL_CLASS}>Brand Guidelines PDF (Optional)</label>
                  <label className="inline-flex h-10 items-center gap-2 rounded-lg border border-dashed border-neutral-300 px-3.5 text-xs font-semibold transition hover:border-[#c6a15b] dark:border-neutral-700 cursor-pointer">
                    <Upload className="h-3.5 w-3.5 text-[#c6a15b]" />
                    <span>
                      {form.brandGuidelinesUrl ? 'Guidelines Uploaded ✓' : 'Upload Guidelines'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      onChange={(e) => uploadAsset('brandGuidelinesUrl', e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className={LABEL_CLASS}>Message to Organizers (Optional)</label>
                <Textarea
                  rows={2}
                  placeholder="Any timing notes, exclusivity requests, or questions..."
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
            </div>

            {/* Policy */}
            <label className="flex items-start gap-2.5 rounded-xl border border-neutral-200 p-4 text-xs dark:border-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={form.acceptedPolicy}
                onChange={(e) => setForm({ ...form, acceptedPolicy: e.target.checked })}
                className="mt-0.5 accent-[#c6a15b]"
              />
              <span className="leading-relaxed">
                I confirm our brand complies with the{' '}
                <strong>Student-Safe Content Policy</strong> (no betting, gambling, tobacco,
                alcohol, or adult content) and acknowledge that sponsors have zero influence over
                tournament entries, seeding, or match outcomes.
              </span>
            </label>

            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-neutral-500">
                <ShieldCheck className="h-3.5 w-3.5 text-[#c6a15b]" />
                Protected by rate limiting &amp; email OTP
              </span>
              <Button
                type="submit"
                disabled={submitting}
                className="gold-gradient text-black font-bold px-6 py-3"
              >
                {submitting ? 'Submitting...' : 'Submit Sponsor Application'}
              </Button>
            </div>
          </Card>
        </form>
      </div>
    </div>
  );
}

export default function SponsorApplyPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl p-10 text-sm text-neutral-500">
          Loading sponsor application...
        </div>
      }
    >
      <SponsorApplyContent />
    </Suspense>
  );
}

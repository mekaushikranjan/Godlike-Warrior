'use client';

import React, { useState } from 'react';
import {
  Building2,
  Trophy,
  AlertTriangle,
  Handshake,
  ShieldAlert,
  CheckCircle2,
  Sliders,
  ScrollText,
  Megaphone,
  FileCode2,
  ArrowRight,
  Clock,
  Image as ImageIcon,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatEnumLabel } from '@/lib/format';
import { Badge, Button, Card, Input, Select, Textarea, statusTone } from '@/components/ui/primitives';

export type AdminTabId =
  | 'overview'
  | 'colleges'
  | 'players'
  | 'tournaments'
  | 'disputes'
  | 'games'
  | 'sponsors'
  | 'content'
  | 'users'
  | 'settings';

const LABEL_CLASS =
  'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400';

export function OverviewTab({
  counts,
  recentLogs = [],
  onSelectTab,
}: {
  counts: any;
  recentLogs?: any[];
  onSelectTab: (tab: AdminTabId) => void;
}) {
  const cards: Array<{
    label: string;
    value: number;
    tab: AdminTabId;
    icon: any;
    hint: string;
    urgent?: boolean;
  }> = [
    {
      label: 'Pending Colleges',
      value: counts?.pendingColleges ?? 0,
      tab: 'colleges',
      icon: Building2,
      hint: 'Applications awaiting verification',
      urgent: (counts?.pendingColleges ?? 0) > 0,
    },
    {
      label: 'Pending Entries',
      value: counts?.pendingEntries ?? 0,
      tab: 'tournaments',
      icon: Trophy,
      hint: 'Team entries awaiting decision',
      urgent: (counts?.pendingEntries ?? 0) > 0,
    },
    {
      label: 'Open Disputes',
      value: counts?.openDisputes ?? 0,
      tab: 'disputes',
      icon: AlertTriangle,
      hint: 'Match protests awaiting ruling',
      urgent: (counts?.openDisputes ?? 0) > 0,
    },
    {
      label: 'Pending Sponsors',
      value: counts?.pendingSponsors ?? 0,
      tab: 'sponsors',
      icon: Handshake,
      hint: 'Brand inquiries for safety review',
      urgent: (counts?.pendingSponsors ?? 0) > 0,
    },
    {
      label: 'Four-Eyes Edits',
      value: counts?.pendingCorrections ?? 0,
      tab: 'disputes',
      icon: ShieldAlert,
      hint: 'Locked score corrections pending',
      urgent: (counts?.pendingCorrections ?? 0) > 0,
    },
    {
      label: 'Approved Colleges',
      value: counts?.totalColleges ?? 0,
      tab: 'colleges',
      icon: CheckCircle2,
      hint: `${counts?.unconfirmedColleges ?? 0} unconfirmed this season`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => onSelectTab(c.tab)}
              className="group text-left transition hover:-translate-y-0.5 cursor-pointer"
            >
              <Card className="flex h-full flex-col justify-between gap-3 p-5 transition group-hover:border-[#c6a15b]">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                    {c.urgent && <span className="h-2 w-2 rounded-full bg-[#c6a15b]" />}
                    {c.label}
                  </span>
                  <Icon className="h-4 w-4 text-[#c6a15b]" />
                </div>
                <div className="font-display text-4xl font-black text-logo-gold">{c.value}</div>
                <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                  <span>{c.hint}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#c6a15b] opacity-0 transition group-hover:opacity-100" />
                </div>
              </Card>
            </button>
          );
        })}
      </div>

      {/* Quick Actions & Recent Audit Trail */}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card className="space-y-4 p-6">
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
            Quick Shortcuts
          </div>
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {[
              { label: 'Launch a new tournament & upload poster', tab: 'tournaments' as const },
              { label: 'Configure games, R2 logos & seasons', tab: 'games' as const },
              { label: 'Verify student IDs & team rosters', tab: 'players' as const },
              { label: 'Manage user roles & Super Admin staff', tab: 'users' as const },
              { label: 'Broadcast platform announcement', tab: 'content' as const },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onSelectTab(item.tab)}
                className="flex w-full items-center justify-between py-3 text-left text-xs font-semibold text-neutral-700 transition hover:text-amber-700 dark:text-neutral-200 dark:hover:text-[#f3d383] cursor-pointer"
              >
                <span>{item.label}</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#c6a15b]" />
              </button>
            ))}
          </div>
        </Card>

        <Card className="space-y-4 p-6">
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
              <Clock className="h-3.5 w-3.5 text-[#c6a15b]" />
              Recent Audit Activity
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('settings')}
              className="text-xs font-semibold text-amber-700 hover:underline dark:text-[#f3d383] cursor-pointer"
            >
              Full Audit Log →
            </button>
          </div>
          {recentLogs.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              No recent audit events recorded.
            </p>
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {recentLogs.map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-neutral-900 dark:text-white">
                      {formatEnumLabel(log.action)}
                    </div>
                    <div className="truncate text-[11px] text-neutral-500">
                      {log.actor?.name || 'System'} • {log.entityType}
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] text-neutral-500">
                    {new Date(log.createdAt).toLocaleDateString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export function SponsorsTab({
  sponsors,
  onReload,
  onNotify,
}: {
  sponsors: any[];
  onReload: () => Promise<void>;
  onNotify: (msg: string | null, err?: string | null) => void;
}) {
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [questions, setQuestions] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState('ALL');

  async function reviewSponsor(id: string, status: string) {
    onNotify(null, null);
    try {
      await apiFetch(`/super-admin/sponsors/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          reason: reasons[id] || `Marked ${formatEnumLabel(status)} by Super Admin`,
          ...(questions[id] ? { reviewerQuestion: questions[id] } : {}),
        }),
      });
      onNotify(`Sponsor updated to ${formatEnumLabel(status)}. Applicant notified by email.`);
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  const filtered =
    statusFilter === 'ALL' ? sponsors : sponsors.filter((s) => s.status === statusFilter);

  return (
    <Card className="space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
            Commercial &amp; Student-Safe Vetting
          </div>
          <h2 className="font-display text-2xl font-black uppercase">
            Sponsor Applications ({filtered.length})
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-950">
          {[
            { id: 'ALL', label: 'All' },
            { id: 'SUBMITTED', label: 'Submitted' },
            { id: 'PENDING', label: 'Pending' },
            { id: 'NEEDS_INFO', label: 'Needs Info' },
            { id: 'APPROVED', label: 'Approved' },
            { id: 'LIVE', label: 'Live' },
            { id: 'COMPLETED', label: 'Completed' },
            { id: 'REJECTED', label: 'Rejected' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                statusFilter === f.id
                  ? 'gold-gradient text-black'
                  : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-300 p-10 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
          No sponsor applications matching this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((sp) => (
            <div
              key={sp.id}
              className="space-y-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  {sp.logoUrl && (
                    <img
                      src={sp.logoUrl}
                      alt={sp.companyName}
                      className="h-12 w-16 shrink-0 rounded-lg border border-neutral-200 bg-black p-1 object-contain dark:border-neutral-800" loading="lazy" decoding="async"
                    />
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-lg font-black uppercase">
                        {sp.companyName}
                      </span>
                      <Badge tone="gold">{formatEnumLabel(sp.tier)}</Badge>
                      <Badge tone={statusTone(sp.status)}>{formatEnumLabel(sp.status)}</Badge>
                      {sp.emailVerified && <Badge tone="success">Email Verified</Badge>}
                      {sp.agreementSignedAt && <Badge tone="success">Agreement Signed</Badge>}
                    </div>
                    <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                      {formatEnumLabel(sp.applicantType || 'COMPANY')} • {sp.contactName} (
                      {sp.contactEmail} • {sp.contactPhone})
                      {sp.tournament ? ` • Event: ${sp.tournament.name}` : ` • ${formatEnumLabel(sp.scope || 'SEASON')}`}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-neutral-500 dark:text-neutral-400">
                      <span>Support: {formatEnumLabel(sp.supportType || 'CASH')}</span>
                      {sp.estimatedValueInr ? <span>Est. Value: ₹{sp.estimatedValueInr}</span> : null}
                      <span>Impressions: {sp.impressionsCount ?? 0}</span>
                      <span>Clicks: {sp.clicksCount ?? 0}</span>
                    </div>
                  </div>
                </div>
              </div>

              {(sp.offerDescription || sp.notes) && (
                <p className="rounded-lg bg-neutral-50 p-3 text-xs text-neutral-700 dark:bg-neutral-950 dark:text-neutral-300">
                  {sp.offerDescription || sp.notes}
                </p>
              )}

              {sp.applicantReply && (
                <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
                  <strong>Applicant Reply:</strong> {sp.applicantReply}
                </p>
              )}

              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  placeholder="Review note / decision reason..."
                  value={reasons[sp.id] ?? sp.reviewReason ?? ''}
                  onChange={(e) => setReasons({ ...reasons, [sp.id]: e.target.value })}
                />
                <Input
                  placeholder="Optional question for applicant..."
                  value={questions[sp.id] ?? sp.reviewerQuestion ?? ''}
                  onChange={(e) => setQuestions({ ...questions, [sp.id]: e.target.value })}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={() => reviewSponsor(sp.id, 'APPROVED')}>
                  Approve
                </Button>
                <Button size="sm" variant="secondary" onClick={() => reviewSponsor(sp.id, 'NEEDS_INFO')}>
                  Ask Question
                </Button>
                <Button size="sm" onClick={() => reviewSponsor(sp.id, 'LIVE')}>
                  Set Live
                </Button>
                <Button size="sm" variant="outline" onClick={() => reviewSponsor(sp.id, 'COMPLETED')}>
                  Complete
                </Button>
                <Button size="sm" variant="secondary" onClick={() => reviewSponsor(sp.id, 'HOLD')}>
                  Hold
                </Button>
                <Button size="sm" variant="danger" onClick={() => reviewSponsor(sp.id, 'REJECTED')}>
                  Reject
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

const ABOUT_IMAGE_SLOTS: Array<{
  key: string;
  label: string;
  group: 'Sections' | 'Core Team';
  fallback: string;
}> = [
  { key: 'heroBanner', label: 'Hero Banner (About Circuit)', group: 'Sections', fallback: '/images/hero-banner.jpg' },
  { key: 'collegesBanner', label: 'Colleges Page Banner', group: 'Sections', fallback: '/images/hero-banner.jpg' },
  { key: 'beat1Stage', label: 'The Movement (Stage)', group: 'Sections', fallback: '/images/about-stage-team.jpg' },
  { key: 'beat2Ops', label: 'Program & Operations', group: 'Sections', fallback: '/images/about-organisers-ops.jpg' },
  { key: 'beat3Arena', label: 'Nationwide Footprint', group: 'Sections', fallback: '/images/hero-banner.jpg' },
  { key: 'beat4Perks', label: 'Pro Pathway & Bootcamp', group: 'Sections', fallback: '/images/about-stage-team.jpg' },
  { key: 'teamPrakhar', label: 'Prakhar Ranjan (Head of Ops)', group: 'Core Team', fallback: '/images/team/prakhar.png' },
  { key: 'teamSanjay', label: 'Sanjoy Kumar Singh', group: 'Core Team', fallback: '/images/team/sanjoy.png' },
  { key: 'teamKrishna', label: 'Krishna', group: 'Core Team', fallback: '/images/team/krishna.png' },
  { key: 'teamAsh', label: 'Ash', group: 'Core Team', fallback: '/images/team/ash.jpg' },
  { key: 'teamBhuvan', label: 'Bhuvan', group: 'Core Team', fallback: '/images/team/bhuvan.jpg' },
  { key: 'teamAryan', label: 'Aryan', group: 'Core Team', fallback: '/images/team/aryan.png' },
];

export function ContentTab({
  items,
  announcements,
  aboutImages = {},
  onReload,
  onNotify,
}: {
  items: any[];
  announcements: any[];
  aboutImages?: Record<string, string>;
  onReload: () => Promise<void>;
  onNotify: (msg: string | null, err?: string | null) => void;
}) {
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [cms, setCms] = useState({
    kind: 'FAQ',
    slug: '',
    title: '',
    body: '',
    isPublished: true,
  });
  const [ann, setAnn] = useState({
    title: '',
    message: '',
    audience: 'ALL',
  });

  async function saveCms(e: React.FormEvent) {
    e.preventDefault();
    onNotify(null, null);
    try {
      await apiFetch('/super-admin/content', { method: 'POST', body: JSON.stringify(cms) });
      setCms({ kind: 'FAQ', slug: '', title: '', body: '', isPublished: true });
      onNotify('Content block published.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function postAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    onNotify(null, null);
    try {
      await apiFetch('/super-admin/announcements', { method: 'POST', body: JSON.stringify(ann) });
      setAnn({ title: '', message: '', audience: 'ALL' });
      onNotify('Platform announcement posted.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function uploadAboutImage(slotKey: string, file: File | undefined) {
    if (!file) return;
    onNotify(null, null);
    setUploadingSlot(slotKey);
    try {
      const fd = new FormData();
      fd.append('folder', 'about');
      fd.append('file', file);
      const uploaded = await apiFetch<{ url: string }>('/media/upload', {
        method: 'POST',
        body: fd,
      });
      await apiFetch('/super-admin/settings/about-images', {
        method: 'PUT',
        body: JSON.stringify({ [slotKey]: uploaded.url }),
      });
      onNotify('About page image updated on Cloudflare R2.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    } finally {
      setUploadingSlot(null);
    }
  }

  async function resetAboutImage(slotKey: string) {
    onNotify(null, null);
    try {
      await apiFetch('/super-admin/settings/about-images', {
        method: 'PUT',
        body: JSON.stringify({ [slotKey]: null }),
      });
      onNotify('About page image reverted to default.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  return (
    <div className="space-y-6">
      {/* About Page Media Manager */}
      <Card className="space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4 dark:border-neutral-800">
          <div className="flex items-center gap-2.5">
            <ImageIcon className="h-5 w-5 text-[#c6a15b]" />
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
                Cloudflare R2 Assets
              </div>
              <h2 className="font-display text-2xl font-black uppercase">
                Page Banners &amp; Team Portraits
              </h2>
            </div>
          </div>
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            Changes go live immediately on /about &amp; /colleges
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ABOUT_IMAGE_SLOTS.map((slot) => {
            const customUrl = aboutImages?.[slot.key];
            const previewUrl = customUrl || slot.fallback;
            const isUploading = uploadingSlot === slot.key;
            return (
              <div
                key={slot.key}
                className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-200 p-3.5 dark:border-neutral-800"
              >
                <div className="space-y-2.5">
                  <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg bg-black">
                    <img
                      src={previewUrl}
                      alt={slot.label}
                      className="h-full w-full object-cover object-top" loading="lazy" decoding="async"
                    />
                    <span className="absolute left-2 top-2 rounded bg-black/75 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#f3d383]">
                      {slot.group}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-neutral-900 dark:text-white">
                      {slot.label}
                    </span>
                    {customUrl && <Badge tone="gold">Custom R2</Badge>}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-dashed border-neutral-300 px-3 py-2 text-xs font-semibold text-neutral-700 transition hover:border-[#c6a15b] dark:border-neutral-700 dark:text-neutral-200 cursor-pointer">
                    <Upload className="h-3.5 w-3.5 text-[#c6a15b]" />
                    <span>{isUploading ? 'Uploading...' : 'Change Image'}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      disabled={isUploading}
                      onChange={(e) => uploadAboutImage(slot.key, e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                  {customUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => resetAboutImage(slot.key)}
                      title="Revert to default image"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
      <Card className="space-y-4 p-6">
        <div className="flex items-center gap-2 border-b border-neutral-200 pb-3 dark:border-neutral-800">
          <FileCode2 className="h-5 w-5 text-[#c6a15b]" />
          <h2 className="font-display text-xl font-black uppercase">CMS Pages &amp; FAQs</h2>
        </div>

        <form onSubmit={saveCms} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLASS}>Kind</label>
              <Select value={cms.kind} onChange={(e) => setCms({ ...cms, kind: e.target.value })}>
                <option value="FAQ">FAQ</option>
                <option value="RULES">Rules / Policy</option>
                <option value="BANNER">Banner / Notice</option>
                <option value="PAGE">Page Content</option>
              </Select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Unique Slug *</label>
              <Input
                required
                placeholder="e.g. fair-play-policy"
                value={cms.slug}
                onChange={(e) => setCms({ ...cms, slug: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className={LABEL_CLASS}>Title *</label>
            <Input
              required
              placeholder="Headline or FAQ question"
              value={cms.title}
              onChange={(e) => setCms({ ...cms, title: e.target.value })}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Body / Markdown *</label>
            <Textarea
              required
              rows={4}
              placeholder="Markdown or plain content..."
              value={cms.body}
              onChange={(e) => setCms({ ...cms, body: e.target.value })}
            />
          </div>
          <Button type="submit" className="gold-gradient font-bold text-black">
            Save Content Block
          </Button>
        </form>

        {items.length > 0 && (
          <div className="divide-y divide-neutral-200 border-t border-neutral-200 pt-3 dark:divide-neutral-800 dark:border-neutral-800">
            {items.map((it) => (
              <div key={it.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <span className="font-bold">{it.title}</span>{' '}
                  <span className="text-neutral-500">({it.slug})</span>
                </div>
                <Badge tone="neutral">{it.kind}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-4 p-6">
        <div className="flex items-center gap-2 border-b border-neutral-200 pb-3 dark:border-neutral-800">
          <Megaphone className="h-5 w-5 text-[#c6a15b]" />
          <h2 className="font-display text-xl font-black uppercase">
            Broadcast Announcements
          </h2>
        </div>

        <form onSubmit={postAnnouncement} className="space-y-3">
          <div>
            <label className={LABEL_CLASS}>Audience</label>
            <Select
              value={ann.audience}
              onChange={(e) => setAnn({ ...ann, audience: e.target.value })}
            >
              <option value="ALL">Everyone (All Users)</option>
              <option value="COLLEGE_ADMIN">College Admins Only</option>
              <option value="PLAYER">Verified Players Only</option>
            </Select>
          </div>
          <div>
            <label className={LABEL_CLASS}>Announcement Title *</label>
            <Input
              required
              placeholder="e.g. Mumbai City Qualifiers Schedule Live"
              value={ann.title}
              onChange={(e) => setAnn({ ...ann, title: e.target.value })}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Message *</label>
            <Textarea
              required
              rows={4}
              placeholder="Announcement body..."
              value={ann.message}
              onChange={(e) => setAnn({ ...ann, message: e.target.value })}
            />
          </div>
          <Button type="submit" className="gold-gradient font-bold text-black">
            Publish Announcement
          </Button>
        </form>

        {announcements.length > 0 && (
          <div className="divide-y divide-neutral-200 border-t border-neutral-200 pt-3 dark:divide-neutral-800 dark:border-neutral-800">
            {announcements.slice(0, 6).map((a) => (
              <div key={a.id} className="py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">{a.title}</span>
                  <Badge tone="neutral">{formatEnumLabel(a.audience)}</Badge>
                </div>
                <p className="mt-1 text-neutral-600 dark:text-neutral-300">{a.message}</p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
    </div>
  );
}

export function SettingsAuditTab({
  openDecisions,
  auditLogs,
  onReload,
  onNotify,
}: {
  openDecisions: any;
  auditLogs: any[];
  onReload: () => Promise<void>;
  onNotify: (msg: string | null, err?: string | null) => void;
}) {
  const [settings, setSettings] = useState<any>(openDecisions || {});
  const [reason, setReason] = useState('');
  const [entityFilter, setEntityFilter] = useState('ALL');

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    onNotify(null, null);
    try {
      await apiFetch('/super-admin/settings/open-decisions', {
        method: 'PUT',
        body: JSON.stringify({
          ...settings,
          reason: reason || 'Updated platform governance settings.',
        }),
      });
      setReason('');
      onNotify('Platform settings updated and recorded in audit log.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  const filteredLogs =
    entityFilter === 'ALL'
      ? auditLogs
      : auditLogs.filter((l) => l.entityType === entityFilter);
  const entityTypes = Array.from(new Set(auditLogs.map((l) => l.entityType)));

  return (
    <div className="space-y-6">
      <Card className="space-y-5 p-6">
        <div className="flex items-center gap-2 border-b border-neutral-200 pb-4 dark:border-neutral-800">
          <Sliders className="h-5 w-5 text-[#c6a15b]" />
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
              Governance Configuration
            </div>
            <h2 className="font-display text-2xl font-black uppercase">
              Platform Rules &amp; Open Decisions
            </h2>
          </div>
        </div>

        <form onSubmit={saveSettings} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className={LABEL_CLASS}>Campus Tournament Mode</label>
              <Select
                value={settings.campusTournamentCreationMode || 'FREE'}
                onChange={(e) =>
                  setSettings({ ...settings, campusTournamentCreationMode: e.target.value })
                }
              >
                <option value="FREE">Auto-Approve (Free)</option>
                <option value="REQUIRES_APPROVAL">Requires Super Admin Approval</option>
              </Select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Allow Unlisted Colleges</label>
              <Select
                value={String(Boolean(settings.allowCollegeAdminNewUnlistedCollege ?? true))}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    allowCollegeAdminNewUnlistedCollege: e.target.value === 'true',
                  })
                }
              >
                <option value="true">Allowed (Pending Review)</option>
                <option value="false">Pre-Listed Institutions Only</option>
              </Select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Min Super Admin Accounts (Floor: 2)</label>
              <Input
                type="number"
                min={2}
                value={settings.minSuperAdminAccounts ?? 2}
                onChange={(e) =>
                  setSettings({ ...settings, minSuperAdminAccounts: Number(e.target.value) })
                }
              />
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[240px] flex-1">
              <label className={LABEL_CLASS}>Written Audit Reason *</label>
              <Input
                required
                placeholder="Why are these settings being changed?"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <Button type="submit" className="gold-gradient font-bold text-black">
              Save Governance Settings
            </Button>
          </div>
        </form>
      </Card>

      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4 dark:border-neutral-800">
          <div className="flex items-center gap-2">
            <ScrollText className="h-5 w-5 text-[#c6a15b]" />
            <h2 className="font-display text-2xl font-black uppercase">
              Immutable Audit Trail ({filteredLogs.length})
            </h2>
          </div>
          <Select
            className="w-52"
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
          >
            <option value="ALL">All Entities</option>
            {entityTypes.map((et) => (
              <option key={et} value={et}>
                {et}
              </option>
            ))}
          </Select>
        </div>

        <div className="divide-y divide-neutral-200 max-h-[540px] overflow-y-auto dark:divide-neutral-800">
          {filteredLogs.map((log) => (
            <div key={log.id} className="py-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="gold">{formatEnumLabel(log.action)}</Badge>
                  <span className="font-semibold text-neutral-900 dark:text-white">
                    {log.entityType}
                  </span>
                  <span className="font-mono text-[11px] text-neutral-500">
                    #{log.entityId.slice(-6)}
                  </span>
                </div>
                <span className="text-[11px] text-neutral-500">
                  {new Date(log.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="mt-1 text-neutral-600 dark:text-neutral-300">
                Actor: <span className="font-semibold">{log.actor?.name || 'System'}</span> (
                {log.actor?.email || formatEnumLabel(log.actorRole)})
                {log.reason ? ` — Reason: "${log.reason}"` : ''}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

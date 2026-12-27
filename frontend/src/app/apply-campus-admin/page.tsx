'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Download,
  Upload,
  CheckCircle2,
  ShieldCheck,
  FileText,
  ArrowLeft,
  Building2,
  Search,
  AlertCircle,
  Lock,
  Sparkles,
  X,
} from 'lucide-react';
import { apiFetch, downloadBlob } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatEnumLabel } from '@/lib/format';
import { Badge, Button, Card, Input, Select, statusTone } from '@/components/ui/primitives';

const STATUS_STEPS = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED'];

const LABEL_CLASS =
  'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400';

const ADMIN_DOC_SLOTS = [
  {
    cat: 'SIGNED_AUTHORISATION',
    title: 'Signed & Stamped Authorisation PDF',
    hint: 'Download your prefilled PDF above, get it signed & stamped by your Principal/Registrar, and upload here.',
  },
  {
    cat: 'ADMIN_GOVT_ID',
    title: 'Applicant Government ID',
    hint: 'Masked Aadhaar (last 4 digits), Passport, PAN, or Driving Licence of the applicant.',
  },
  {
    cat: 'ADMIN_COLLEGE_ID',
    title: 'College ID / Appointment Proof',
    hint: 'Official institutional ID card or faculty/student coordinator appointment letter.',
  },
];

export default function ApplyCampusAdminPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [myCollege, setMyCollege] = useState<any>(null);
  const [claimSearch, setClaimSearch] = useState('');
  const [claimable, setClaimable] = useState<any[]>([]);
  const [alreadyRegistered, setAlreadyRegistered] = useState<any[]>([]);
  const [existingCollegeId, setExistingCollegeId] = useState('');
  const [docs, setDocs] = useState<any[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [form, setForm] = useState({
    name: '',
    type: 'COLLEGE',
    affiliatedUniversity: '',
    address: '',
    city: '',
    state: '',
    pinCode: '',
    officialWebsite: '',
    officialEmailDomain: '',
    logoUrl: '',
    registrationNumber: '',
    principalName: '',
    principalContact: '',
    facultyAdvisorName: '',
    facultyAdvisorContact: '',
    adminName: '',
    adminDesignation: 'Campus Esports Coordinator',
    adminOfficialEmail: '',
    adminPhone: '',
    adminCourseEndMonth: '',
    acceptedCodeOfConduct: false,
    acceptedDataProtection: false,
    acceptedPlatformTerms: false,
  });

  const loadMyCollege = useCallback(async () => {
    if (!user) return;
    try {
      const d = await apiFetch<any>('/colleges/my-college');
      if (d.college) {
        setMyCollege(d.college);
        setDocs(d.college.documents || []);
        setForm((prev) => ({
          ...prev,
          name: d.college.name || '',
          type: d.college.type || 'COLLEGE',
          affiliatedUniversity: d.college.affiliatedUniversity || '',
          address: d.college.address || '',
          city: d.college.city || '',
          state: d.college.state || '',
          pinCode: d.college.pinCode || '',
          officialWebsite: d.college.officialWebsite || '',
          officialEmailDomain: d.college.officialEmailDomain || '',
          logoUrl: d.college.logoUrl || '',
          registrationNumber: d.college.registrationNumber || '',
          principalName: d.college.principalName || '',
          principalContact: d.college.principalContact || '',
          facultyAdvisorName: d.college.facultyAdvisorName || '',
          facultyAdvisorContact: d.college.facultyAdvisorContact || '',
          adminName: d.college.registrations?.[0]?.adminName || user.name || '',
          adminDesignation:
            d.college.registrations?.[0]?.adminDesignation || 'Campus Esports Coordinator',
          adminOfficialEmail:
            d.college.registrations?.[0]?.adminOfficialEmail || user.email || '',
          adminPhone: d.college.registrations?.[0]?.adminPhone || user.phone || '',
          adminCourseEndMonth:
            d.college.registrations?.[0]?.adminCourseEndMonth || d.college.adminCourseEndMonth || '',
          acceptedCodeOfConduct: Boolean(d.college.registrations?.[0]?.acceptedCodeOfConduct),
          acceptedDataProtection: Boolean(d.college.registrations?.[0]?.acceptedDataProtection),
          acceptedPlatformTerms: Boolean(d.college.registrations?.[0]?.acceptedPlatformTerms),
        }));
      } else {
        setForm((prev) => ({
          ...prev,
          adminName: user.name || '',
          adminOfficialEmail: user.email || '',
          adminPhone: user.phone || '',
        }));
      }
    } catch {
      // ignore initial load errors
    }
  }, [user]);

  useEffect(() => {
    loadMyCollege();
  }, [loadMyCollege]);

  async function searchColleges() {
    setError(null);
    try {
      const res = await apiFetch<{ colleges: any[]; alreadyRegistered?: any[] }>(
        `/colleges/search-claimable?q=${encodeURIComponent(claimSearch)}`
      );
      setClaimable(res.colleges || []);
      setAlreadyRegistered(res.alreadyRegistered || []);
    } catch (e: any) {
      setError(e.message);
    }
  }

  function selectClaimable(c: any) {
    setExistingCollegeId(c.id);
    setForm((prev) => ({
      ...prev,
      name: c.name,
      type: c.type,
      affiliatedUniversity: c.affiliatedUniversity,
      address: c.address,
      city: c.city,
      state: c.state,
      pinCode: c.pinCode,
      officialWebsite: c.officialWebsite,
      officialEmailDomain: c.officialEmailDomain,
      logoUrl: c.logoUrl || '',
      registrationNumber: c.registrationNumber || '',
      principalName: c.principalName,
      principalContact: c.principalContact,
    }));
  }

  async function saveOrSubmit(submitNow: boolean) {
    setError(null);
    setMessage(null);
    if (submitNow && !form.logoUrl) {
      setError('Please upload your College Logo before submitting for review.');
      return;
    }
    if (submitNow && !allDocsUploaded) {
      setError(
        'Please save your draft and upload all 3 required proofs (Signed Authorisation PDF, Government ID, and College ID) before submitting for review.'
      );
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/colleges/register', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          existingCollegeId: existingCollegeId || undefined,
          submitNow,
        }),
      });
      setMessage(
        submitNow
          ? 'Campus Admin application submitted! Super Admins have been notified to review your documents.'
          : 'Draft saved. Download the prefilled PDF authorisation form below, get it signed and stamped, then upload all required proofs.'
      );
      await loadMyCollege();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function uploadCollegeLogo(file: File | undefined) {
    if (!file) return;
    setError(null);
    setMessage(null);
    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append('folder', 'colleges');
      fd.append('file', file);
      const uploaded = await apiFetch<{ url: string }>('/media/upload', {
        method: 'POST',
        body: fd,
      });
      setForm((prev) => ({ ...prev, logoUrl: uploaded.url }));
      setMessage('College logo uploaded to Cloudflare R2. Save draft or submit to keep it.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setUploadingLogo(false);
    }
  }

  async function uploadProof(category: string, file: File | undefined) {
    if (!file) return;
    setError(null);
    setMessage(null);
    const fd = new FormData();
    fd.append('category', category);
    fd.append('file', file);
    try {
      const res = await apiFetch<{ document: any }>('/colleges/my-college/documents', {
        method: 'POST',
        body: fd,
      });
      setDocs((prev) => [res.document, ...prev]);
      setMessage(`Encrypted upload complete: ${file.name}`);
    } catch (e: any) {
      setError(e.message);
    }
  }

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/');
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return null;
  }

  const hasDraft = Boolean(myCollege);
  const uploadedCatSet = new Set(docs.map((d: any) => d.category));
  const allDocsUploaded = ADMIN_DOC_SLOTS.every((s) => uploadedCatSet.has(s.cat));
  const isSubmittedOrApproved =
    myCollege && ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED'].includes(myCollege.status);

  return (
    <div className="pb-20">
      {/* Stage Hero Banner */}
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black text-white">
        <img
          src="/images/hero-banner.jpg"
          alt="GodLike Warriors Institutional Onboarding"
          className="absolute inset-0 h-full w-full object-cover opacity-35" loading="lazy" decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black via-black/85 to-black/65" />

        <div className="relative mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-end md:justify-between md:py-12">
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#c6a15b]">
              Institution Verification
            </p>
            <h1 className="font-display text-4xl font-black uppercase tracking-tight sm:text-5xl">
              Apply For Campus Admin
            </h1>
            <p className="max-w-2xl text-sm text-neutral-300">
              Register or claim your college, generate your prefilled institutional authorisation
              letter, and upload encrypted identity &amp; appointment proofs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {myCollege && (
              <Badge tone={statusTone(myCollege.status)}>
                Status: {formatEnumLabel(myCollege.status)}
              </Badge>
            )}
            <Link href="/dashboard">
              <Button variant="outline" className="border-neutral-700 text-white hover:bg-neutral-900">
                <ArrowLeft className="h-4 w-4" />
                Back to Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-6 px-4 pt-8 sm:px-6">
        {/* Global Status Alerts */}
        {(error || message) && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
              error
                ? 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {error ? (
                <AlertCircle className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>{error || message}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMessage(null);
              }}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Application Stepper */}
        {myCollege && (
          <Card className="space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-[#c6a15b]" />
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                    Verification Pipeline
                  </div>
                  <h2 className="font-display text-xl font-black uppercase">
                    {myCollege.name}
                  </h2>
                </div>
              </div>
              <Badge tone={statusTone(myCollege.status)}>
                {formatEnumLabel(myCollege.status)}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {STATUS_STEPS.map((st, idx) => {
                const currentIdx = STATUS_STEPS.indexOf(myCollege.status);
                const done = currentIdx >= idx || myCollege.status === 'APPROVED';
                const isCurrent = myCollege.status === st;
                return (
                  <div
                    key={st}
                    className={`rounded-xl border p-3 transition ${
                      isCurrent
                        ? 'border-[#c6a15b] bg-[#c6a15b]/15 text-amber-900 dark:text-[#f3d383]'
                        : done
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                          : 'border-neutral-200 text-neutral-400 dark:border-neutral-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest">
                      <span>Step 0{idx + 1}</span>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </div>
                    <div className="mt-1 text-xs font-bold">{formatEnumLabel(st)}</div>
                  </div>
                );
              })}
            </div>

            {myCollege.registrations?.[0]?.decisionReason && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-[#f3d383]">
                <span className="font-bold uppercase tracking-wider">Reviewer Note: </span>
                {myCollege.registrations[0].decisionReason}
              </div>
            )}
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_310px] lg:items-start">
          {/* Main Left Wizard */}
          <div className="space-y-6">
            {/* Step 1: Search & Claim Existing College */}
            <Card className="space-y-4 p-6">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
                  Step 01 • Optional Lookup
                </div>
                <h2 className="font-display text-2xl font-black uppercase tracking-tight">
                  Search Pre-Listed Institutions
                </h2>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  Check if your college already exists without an assigned Campus Admin before
                  creating a new entry.
                </p>
              </div>

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Input
                    placeholder="Search institution name or city (e.g. Mumbai, IIT)..."
                    value={claimSearch}
                    onChange={(e) => setClaimSearch(e.target.value)}
                  />
                </div>
                <Button type="button" variant="secondary" onClick={searchColleges}>
                  <Search className="h-4 w-4" />
                  Search
                </Button>
              </div>

              {claimable.length > 0 && (
                <div className="space-y-2 pt-1">
                  {claimable.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 p-3.5 text-sm dark:border-neutral-800"
                    >
                      <div>
                        <div className="font-bold">{c.name}</div>
                        <div className="text-xs text-neutral-500 dark:text-neutral-400">
                          {c.city}, {c.state} • {c.officialEmailDomain}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant={existingCollegeId === c.id ? 'primary' : 'outline'}
                        onClick={() => selectClaimable(c)}
                      >
                        {existingCollegeId === c.id ? 'Selected' : 'Claim College'}
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {alreadyRegistered.length > 0 && (
                <div className="space-y-2 pt-1">
                  {alreadyRegistered.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 text-sm"
                    >
                      <div>
                        <div className="font-bold">{c.name}</div>
                        <div className="text-xs text-neutral-500 dark:text-neutral-400">
                          {c.city}, {c.state}
                        </div>
                      </div>
                      <Badge tone="warning">Already Registered • Campus Admin Assigned</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Step 2: Institution & Applicant Details */}
            <Card className="space-y-8 p-6">
              <div className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
                <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
                  Step 02 • Official Record
                </div>
                <h2 className="font-display text-2xl font-black uppercase tracking-tight">
                  Institution &amp; Campus Admin Details
                </h2>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  Save your draft first to unlock the prefilled PDF authorisation generator, then
                  submit once your signed letter and IDs are uploaded.
                </p>
              </div>

              {/* A. Institution Profile */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                  A. Institution Information
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={LABEL_CLASS}>College / Institution Name *</label>
                    <Input
                      placeholder="e.g. St. Xavier's College"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Institution Type *</label>
                    <Select
                      value={form.type}
                      onChange={(e) => setForm({ ...form, type: e.target.value })}
                    >
                      <option value="UNIVERSITY">University</option>
                      <option value="COLLEGE">College</option>
                      <option value="INSTITUTE">Institute</option>
                      <option value="POLYTECHNIC">Polytechnic</option>
                    </Select>
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Affiliated University or Board *</label>
                    <Input
                      placeholder="e.g. University of Mumbai"
                      value={form.affiliatedUniversity}
                      onChange={(e) => setForm({ ...form, affiliatedUniversity: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Registration / Affiliation Number</label>
                    <Input
                      placeholder="AISHE / UGC / Affiliation code"
                      value={form.registrationNumber}
                      onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={LABEL_CLASS}>Campus Address *</label>
                    <Input
                      placeholder="Street, campus block, locality"
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>City *</label>
                    <Input
                      placeholder="Mumbai"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>State *</label>
                    <Input
                      placeholder="Maharashtra"
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>6-Digit PIN Code *</label>
                    <Input
                      placeholder="400001"
                      value={form.pinCode}
                      onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Official Website *</label>
                    <Input
                      placeholder="https://college.ac.in"
                      value={form.officialWebsite}
                      onChange={(e) => setForm({ ...form, officialWebsite: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Official Email Domain *</label>
                    <Input
                      placeholder="e.g. xaviers.edu"
                      value={form.officialEmailDomain}
                      onChange={(e) => setForm({ ...form, officialEmailDomain: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>College Logo * (Uploaded to R2)</label>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex h-10 items-center gap-2 rounded-lg border border-dashed border-neutral-300 px-3.5 text-xs font-semibold text-neutral-700 transition hover:border-[#c6a15b] dark:border-neutral-700 dark:text-neutral-200 cursor-pointer">
                        <Upload className="h-3.5 w-3.5 text-[#c6a15b]" />
                        <span>
                          {uploadingLogo
                            ? 'Uploading...'
                            : form.logoUrl
                              ? 'Change College Logo'
                              : 'Upload College Logo'}
                        </span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp"
                          disabled={uploadingLogo}
                          onChange={(e) => uploadCollegeLogo(e.target.files?.[0])}
                          className="hidden"
                        />
                      </label>
                      {form.logoUrl && (
                        <img
                          src={form.logoUrl}
                          alt="College logo preview"
                          className="h-10 w-10 rounded-lg border border-neutral-200 bg-black object-contain p-0.5 dark:border-neutral-800" loading="lazy" decoding="async"
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* B. Authority Contacts */}
              <div className="space-y-4 border-t border-neutral-200 pt-6 dark:border-neutral-800">
                <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                  B. Institutional Authority &amp; Faculty Advisor
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={LABEL_CLASS}>Principal / Director / Registrar Name *</label>
                    <Input
                      placeholder="Dr. Full Name"
                      value={form.principalName}
                      onChange={(e) => setForm({ ...form, principalName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Principal / Director Contact *</label>
                    <Input
                      placeholder="Official email or phone"
                      value={form.principalContact}
                      onChange={(e) => setForm({ ...form, principalContact: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Faculty Advisor Name (Optional)</label>
                    <Input
                      placeholder="Sports / Cultural Faculty Head"
                      value={form.facultyAdvisorName}
                      onChange={(e) => setForm({ ...form, facultyAdvisorName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Faculty Advisor Contact (Optional)</label>
                    <Input
                      placeholder="Email or phone"
                      value={form.facultyAdvisorContact}
                      onChange={(e) => setForm({ ...form, facultyAdvisorContact: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* C. Applicant Details */}
              <div className="space-y-4 border-t border-neutral-200 pt-6 dark:border-neutral-800">
                <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                  C. Applicant Details
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={LABEL_CLASS}>Applicant Full Name *</label>
                    <Input
                      placeholder="Legal name matching ID"
                      value={form.adminName}
                      onChange={(e) => setForm({ ...form, adminName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Campus Designation *</label>
                    <Input
                      placeholder="e.g. Sports Secretary / Esports Coordinator"
                      value={form.adminDesignation}
                      onChange={(e) => setForm({ ...form, adminDesignation: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Official College Email *</label>
                    <Input
                      placeholder="name@college.ac.in"
                      value={form.adminOfficialEmail}
                      onChange={(e) => setForm({ ...form, adminOfficialEmail: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Course End Month (Appointed Until — MM/YY) *</label>
                    <Input
                      required
                      placeholder="MM/YY (e.g. 05/28)"
                      pattern="^(0[1-9]|1[0-2])\/\d{2,4}$"
                      title="Enter course completion month as MM/YY (e.g. 05/28)"
                      value={form.adminCourseEndMonth}
                      onChange={(e) => setForm({ ...form, adminCourseEndMonth: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Phone Number *</label>
                    <Input
                      placeholder="+91 98XXXXXXXX"
                      value={form.adminPhone}
                      onChange={(e) => setForm({ ...form, adminPhone: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* D. Compliance Declarations */}
              <div className="space-y-3 border-t border-neutral-200 pt-6 dark:border-neutral-800">
                <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                  D. Governance &amp; Privacy Declarations
                </h3>
                <div className="space-y-2.5 text-xs text-neutral-700 dark:text-neutral-200">
                  <label className="flex items-start gap-2.5 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.acceptedCodeOfConduct}
                      onChange={(e) =>
                        setForm({ ...form, acceptedCodeOfConduct: e.target.checked })
                      }
                      className="mt-0.5 accent-[#c6a15b]"
                    />
                    <span>I accept the GodLike Warriors Institutional Code of Conduct.</span>
                  </label>
                  <label className="flex items-start gap-2.5 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.acceptedDataProtection}
                      onChange={(e) =>
                        setForm({ ...form, acceptedDataProtection: e.target.checked })
                      }
                      className="mt-0.5 accent-[#c6a15b]"
                    />
                    <span>
                      I accept student Data Protection duties (DPDP Act compliance, strict
                      student-proof confidentiality, and zero unauthorised sharing).
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.acceptedPlatformTerms}
                      onChange={(e) =>
                        setForm({ ...form, acceptedPlatformTerms: e.target.checked })
                      }
                      className="mt-0.5 accent-[#c6a15b]"
                    />
                    <span>I accept the Platform Terms &amp; Fair Play Policy.</span>
                  </label>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 border-t border-neutral-200 pt-5 dark:border-neutral-800">
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => saveOrSubmit(false)}
                >
                  Save Draft
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    downloadBlob(
                      '/colleges/my-college/authorisation-pdf',
                      'college-authorisation-form.pdf',
                      {
                        college: form,
                        adminName: form.adminName,
                        adminDesignation: form.adminDesignation,
                        adminOfficialEmail: form.adminOfficialEmail,
                        adminPhone: form.adminPhone,
                      }
                    )
                  }
                >
                  <Download className="h-4 w-4" />
                  Download Prefilled Authorisation PDF
                </Button>
                <Button
                  type="button"
                  disabled={saving}
                  className="gold-gradient text-black font-bold ml-auto"
                  onClick={() => saveOrSubmit(true)}
                >
                  Submit Application for Review
                </Button>
              </div>
            </Card>

            {/* Step 3: Encrypted Document Uploads */}
            <Card className="space-y-5 p-6">
              <div className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
                <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
                  Step 03 • AES-256-GCM Vault
                </div>
                <h2 className="font-display text-2xl font-black uppercase tracking-tight">
                  Upload Authorisation &amp; Identity Proofs
                </h2>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  Save your draft above first, then upload the signed &amp; stamped letter alongside
                  your IDs. Accessible strictly to you and Super Admins.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {ADMIN_DOC_SLOTS.map((item) => {
                  const latest = docs.find((d) => d.category === item.cat);
                  return (
                    <div
                      key={item.cat}
                      className="flex flex-col justify-between gap-4 rounded-xl border border-neutral-200 p-4 transition hover:border-[#c6a15b]/70 dark:border-neutral-800"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold leading-snug">{item.title}</span>
                          {latest ? (
                            <Badge tone="success">Uploaded</Badge>
                          ) : (
                            <Badge tone="warning">Required</Badge>
                          )}
                        </div>
                        <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                          {item.hint}
                        </p>
                      </div>

                      {latest && (
                        <button
                          type="button"
                          onClick={() =>
                            downloadBlob(`/colleges/documents/${latest.id}`, latest.originalFilename)
                          }
                          className="flex items-center gap-1.5 rounded-lg bg-neutral-100 px-2.5 py-2 text-left text-[11px] font-semibold text-amber-700 hover:underline dark:bg-neutral-900 dark:text-[#f3d383] cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{latest.originalFilename}</span>
                        </button>
                      )}

                      <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-neutral-300 px-3 py-2.5 text-xs font-semibold text-neutral-700 transition hover:border-[#c6a15b] hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-950 cursor-pointer">
                        <Upload className="h-3.5 w-3.5 text-[#c6a15b]" />
                        <span>{latest ? 'Replace File' : 'Upload File'}</span>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg"
                          onChange={(e) => uploadProof(item.cat, e.target.files?.[0])}
                          className="hidden"
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Right Rail: Checklist & Governance Guide */}
          <aside className="space-y-4 lg:sticky lg:top-20">
            <Card className="space-y-4 p-5">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
                  Submission Checklist
                </div>
                <h3 className="font-display text-xl font-black uppercase">
                  Approval Readiness
                </h3>
              </div>

              <div className="space-y-2.5 text-xs">
                {[
                  { label: 'Institution Draft Saved', done: hasDraft },
                  { label: 'College Logo Uploaded', done: Boolean(form.logoUrl) },
                  {
                    label: 'Signed Authorisation Uploaded',
                    done: uploadedCatSet.has('SIGNED_AUTHORISATION'),
                  },
                  {
                    label: 'Govt ID & College ID Uploaded',
                    done:
                      uploadedCatSet.has('ADMIN_GOVT_ID') &&
                      uploadedCatSet.has('ADMIN_COLLEGE_ID'),
                  },
                  { label: 'Submitted for Super Admin Review', done: Boolean(isSubmittedOrApproved) },
                ].map((step) => (
                  <div
                    key={step.label}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 ${
                      step.done
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                        : 'border-neutral-200 text-neutral-600 dark:border-neutral-800 dark:text-neutral-400'
                    }`}
                  >
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        step.done ? 'text-emerald-500' : 'text-neutral-400'
                      }`}
                    />
                    <span className="font-medium">{step.label}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="space-y-3 p-5 text-xs">
              <div className="flex items-center gap-2 font-bold text-neutral-900 dark:text-white">
                <Lock className="h-4 w-4 text-[#c6a15b]" />
                What Happens After Approval?
              </div>
              <ul className="space-y-2 text-neutral-600 dark:text-neutral-400 leading-relaxed list-disc pl-4">
                <li>Your account gains College Admin permissions for your verified institution.</li>
                <li>You can verify student IDs &amp; game UIDs exclusively within your campus.</li>
                <li>You unlock tournament squad entry and official college bracket representation.</li>
              </ul>
              {allDocsUploaded && (
                <div className="rounded-lg bg-[#c6a15b]/10 px-3 py-2 font-semibold text-amber-800 dark:text-[#f3d383]">
                  All 3 required documents are encrypted &amp; attached. Ready to submit!
                </div>
              )}
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
}

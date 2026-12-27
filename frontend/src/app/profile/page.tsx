'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { DashboardSkeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  UserCheck,
  Upload,
  Gamepad2,
  Building2,
  ArrowRight,
  ArrowLeft,
  FileText,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Lock,
  Mail,
  Phone,
  X,
} from 'lucide-react';
import { apiFetch, downloadBlob } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatEnumLabel } from '@/lib/format';
import { Badge, Button, Card, Input, Select, statusTone } from '@/components/ui/primitives';
import { CampusAdminInterestModal } from '@/components/campus-admin-interest-modal';

type ProfileTab = 'personal' | 'proofs' | 'games';

const LABEL_CLASS =
  'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400';

const PROOF_SLOTS = [
  {
    cat: 'GOVT_ID',
    title: 'Govt ID / Masked Aadhaar',
    hint: 'Masked Aadhaar (last 4 digits) or Passport / Driving Licence',
    required: true,
  },
  {
    cat: 'COLLEGE_ID',
    title: 'College ID / Bonafide',
    hint: 'Current academic year student ID card or fee receipt',
    required: true,
  },
  {
    cat: 'SELFIE_WITH_ID',
    title: 'Selfie with ID',
    hint: 'Optional unless requested by your College Admin',
    required: false,
  },
  {
    cat: 'GUARDIAN_CONSENT',
    title: 'Guardian Consent Form',
    hint: 'Mandatory for players under 18 years of age',
    required: false,
  },
];

export default function ProfilePage() {
  const router = useRouter();
  const { user, loading, showCampusAdmin, setCampusAdminInterest, refreshUser } = useAuth();
  const [interestModalOpen, setInterestModalOpen] = useState(false);
  const [tab, setTab] = useState<ProfileTab>('personal');
  const [profile, setProfile] = useState<any>(null);
  const [colleges, setColleges] = useState<any[]>([]);
  const [games, setGames] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [personalForm, setPersonalForm] = useState({
    name: '',
    displayName: '',
    phone: '',
    dateOfBirth: '',
    gender: '',
    city: '',
    state: '',
    collegeId: '',
    course: '',
    yearOfStudy: '',
    enrollmentNumber: '',
    discord: '',
    instagram: '',
    guardianName: '',
    guardianPhone: '',
    guardianConsentGiven: false,
    acceptedFairPlay: false,
  });

  const [proofConsent, setProofConsent] = useState(false);

  const [gameForm, setGameForm] = useState({
    gameId: '',
    inGameId: '',
    inGameName: '',
    serverRegion: 'India',
    platform: 'PC',
    currentRank: '',
    yearsExperience: '',
    primaryRole: '',
    secondaryRole: '',
  });
  const [gameScreenshot, setGameScreenshot] = useState<File | null>(null);

  const loadAll = useCallback(async () => {
    if (!user) return;
    const [meRes, colRes, gameRes] = await Promise.all([
      apiFetch<{ profile: any }>('/player/me'),
      apiFetch<{ colleges: any[] }>('/player/approved-colleges'),
      apiFetch<{ games: any[] }>('/games'),
    ]);
    const p = meRes.profile;
    setProfile(p);
    setColleges(colRes.colleges || []);
    setGames(gameRes.games || []);

    if (gameRes.games?.[0]) {
      setGameForm((g) => ({ ...g, gameId: g.gameId || gameRes.games[0].id }));
    }

    setPersonalForm({
      name: p.name || '',
      displayName: p.displayName || '',
      phone: p.phone || '',
      dateOfBirth: p.dateOfBirth ? p.dateOfBirth.slice(0, 10) : '',
      gender: p.gender || '',
      city: p.city || '',
      state: p.state || '',
      collegeId: p.playerRecord?.collegeId || '',
      course: p.course || '',
      yearOfStudy: p.yearOfStudy || '',
      enrollmentNumber: p.enrollmentNumber || '',
      discord: p.socialLinks?.discord || '',
      instagram: p.socialLinks?.instagram || '',
      guardianName: p.guardianName || '',
      guardianPhone: p.guardianPhone || '',
      guardianConsentGiven: Boolean(p.guardianConsentGiven),
      acceptedFairPlay: Boolean(p.acceptedFairPlay),
    });
  }, [user]);

  useEffect(() => {
    const paramTab = new URLSearchParams(window.location.search).get('tab');
    if (paramTab === 'personal' || paramTab === 'proofs' || paramTab === 'games') {
      setTab(paramTab);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    setSaving(true);
    try {
      await apiFetch('/player/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          ...personalForm,
          socialLinks: {
            discord: personalForm.discord,
            instagram: personalForm.instagram,
          },
        }),
      });
      setMsg('Account and college details updated.');
      await Promise.all([loadAll(), refreshUser()]);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function uploadProof(category: string, file: File | undefined) {
    if (!file) return;
    setErr(null);
    setMsg(null);
    const fd = new FormData();
    fd.append('category', category);
    fd.append('consentAccepted', String(proofConsent));
    fd.append('file', file);
    try {
      await apiFetch('/player/proofs', { method: 'POST', body: fd });
      setMsg(`Encrypted document uploaded (${formatEnumLabel(category)}).`);
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  async function saveGame(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const fd = new FormData();
    Object.entries(gameForm).forEach(([k, v]) => {
      if (v) fd.append(k, String(v));
    });
    if (gameScreenshot) fd.append('screenshot', gameScreenshot);
    try {
      await apiFetch('/player/games', { method: 'POST', body: fd });
      setMsg('Game ID and in-game roles saved.');
      setGameScreenshot(null);
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  function jumpForMissingItem(itemText: string): ProfileTab {
    const lower = itemText.toLowerCase();
    if (lower.includes('proof') || lower.includes('id') || lower.includes('aadhaar')) return 'proofs';
    if (lower.includes('game') || lower.includes('role')) return 'games';
    return 'personal';
  }

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/');
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return <DashboardSkeleton />;
  }

  const selectedGame = games.find((g) => g.id === gameForm.gameId);
  const roleChoices: string[] = Array.isArray(selectedGame?.inGameRoles)
    ? selectedGame.inGameRoles
    : ['IGL', 'Assaulter', 'Support', 'Sniper'];

  const isUnder18Computed = (() => {
    if (!personalForm.dateOfBirth) return false;
    const dob = new Date(personalForm.dateOfBirth);
    const now = new Date();
    let age = now.getFullYear() - dob.getFullYear();
    const m = now.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
    return age < 18;
  })();

  const uploadedDocs = profile?.documents || [];
  const playerGames = profile?.games || [];
  const completionPct = profile?.completion?.percentage ?? 0;
  const missingItems: string[] = profile?.completion?.missing || [];

  const tabs: Array<{ id: ProfileTab; label: string; icon: any; count?: number }> = [
    { id: 'personal', label: 'Personal & College', icon: UserCheck },
    { id: 'proofs', label: 'Identity Proofs', icon: Upload, count: uploadedDocs.length },
    { id: 'games', label: 'Games & UIDs', icon: Gamepad2, count: playerGames.length },
  ];

  return (
    <div className="pb-20">
      {/* Header */}
      <section className="relative overflow-hidden border-b border-neutral-800 bg-black text-white">
        <img
          src="/images/banners/finals-gold.jpg"
          alt="GodLike Warriors Profile"
          className="absolute inset-0 h-full w-full object-cover opacity-30" loading="lazy" decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black via-black/85 to-black/65" />

        <div className="relative mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-end md:justify-between md:py-12">
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#c6a15b]">
              Account &amp; Verification
            </p>
            <h1 className="font-display text-4xl font-black uppercase tracking-tight sm:text-5xl">
              {profile?.displayName || user.name || 'My Profile'}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-neutral-300">
              <span>{user.email}</span>
              <span className="text-neutral-600" aria-hidden="true">•</span>
              <span>{formatEnumLabel(user.role)}</span>
              <span className="text-neutral-600" aria-hidden="true">•</span>
              <span>{profile?.playerRecord?.college?.name || 'College not yet selected'}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link href="/dashboard">
              <Button variant="outline" className="border-neutral-700 text-white hover:bg-neutral-900">
                <ArrowLeft className="h-4 w-4" />
                Back to Dashboard
              </Button>
            </Link>
            {(showCampusAdmin || Boolean(profile?.collegeAdminOf)) && (
              <Link href="/apply-campus-admin">
                <Button className="gold-gradient text-black font-bold">
                  <Building2 className="h-4 w-4" />
                  Campus Admin
                </Button>
              </Link>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-[290px_1fr] lg:items-start">
          {/* Left Account Rail */}
          <aside className="space-y-4 lg:sticky lg:top-20">
            <Card className="space-y-4 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                    Profile Completion
                  </div>
                  <div className="font-display text-3xl font-black text-logo-gold">
                    {completionPct}%
                  </div>
                </div>
                <Badge tone={completionPct === 100 ? 'success' : 'gold'}>
                  {completionPct === 100 ? 'Complete' : 'In Progress'}
                </Badge>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                <div
                  className="gold-gradient h-full transition-all duration-500"
                  style={{ width: `${completionPct}%` }}
                />
              </div>

              {missingItems.length > 0 ? (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                    Remaining steps:
                  </div>
                  <div className="space-y-1">
                    {missingItems.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setTab(jumpForMissingItem(m))}
                        className="flex w-full items-center justify-between rounded-lg border border-neutral-200 px-2.5 py-1.5 text-left text-xs text-neutral-700 transition hover:border-[#c6a15b] hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-950 cursor-pointer"
                      >
                        <span className="truncate">{m}</span>
                        <ArrowRight className="h-3 w-3 shrink-0 text-[#c6a15b]" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  All identity and game checks completed.
                </div>
              )}
            </Card>

            <Card className="space-y-3 p-5 text-xs">
              <div className="text-[11px] font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                Account Summary
              </div>
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5 text-neutral-700 dark:text-neutral-300">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-[#c6a15b]" />
                  <span className="truncate">{user.email}</span>
                </div>
                <div className="flex items-center gap-2.5 text-neutral-700 dark:text-neutral-300">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-[#c6a15b]" />
                  <span>{profile?.phone || 'Phone not added'}</span>
                </div>
                <div className="flex items-center gap-2.5 text-neutral-700 dark:text-neutral-300">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[#c6a15b]" />
                  <span>
                    {profile?.playerRecord?.verifiedStudent
                      ? 'Verified college student'
                      : 'Student proof pending review'}
                  </span>
                </div>
              </div>

              {!showCampusAdmin && !profile?.collegeAdminOf && (
                <div className="border-t border-neutral-200 pt-3 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => setInterestModalOpen(true)}
                    className="flex w-full items-center justify-between rounded-lg border border-neutral-200 px-3 py-2 text-left text-xs font-semibold text-neutral-700 transition hover:border-[#c6a15b] hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-950 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Building2 className="h-3.5 w-3.5 text-[#c6a15b]" />
                      Interested in Campus Admin?
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#c6a15b]" />
                  </button>
                </div>
              )}
            </Card>
          </aside>

          <CampusAdminInterestModal
            open={interestModalOpen}
            onClose={() => setInterestModalOpen(false)}
            onAccept={() => {
              setCampusAdminInterest(true);
              setInterestModalOpen(false);
            }}
          />

          {/* Right Account Settings Workspace */}
          <div className="space-y-6">
            <div className="flex flex-wrap gap-2 rounded-2xl border border-neutral-200 bg-white p-1.5 dark:border-neutral-800 dark:bg-black">
              {tabs.map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTab(t.id);
                      setMsg(null);
                      setErr(null);
                    }}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'gold-gradient text-black shadow-sm'
                        : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                    {typeof t.count === 'number' && t.count > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                          active
                            ? 'bg-black/20 text-black'
                            : 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                        }`}
                      >
                        {t.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {(msg || err) && (
              <div
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                  err
                    ? 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
                    : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {err ? (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  )}
                  <span>{err || msg}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMsg(null);
                    setErr(null);
                  }}
                  className="opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Tab 1: Personal & College Details */}
            {tab === 'personal' && (
              <Card className="p-6">
                <form onSubmit={saveProfile} className="space-y-8">
                  <div className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
                    <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
                      Section 01
                    </div>
                    <h2 className="font-display text-2xl font-black uppercase tracking-tight">
                      Personal &amp; College Identity
                    </h2>
                    <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                      Only your display name, college, city, and game roles appear publicly. Legal
                      identity, phone, and enrollment details stay private.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                      01. Basic Identity
                    </h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className={LABEL_CLASS}>Full Name (As on Government ID) *</label>
                        <Input
                          required
                          placeholder="e.g. Aarav Sharma"
                          value={personalForm.name}
                          onChange={(e) => setPersonalForm({ ...personalForm, name: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Display Name / Gamer Tag *</label>
                        <Input
                          required
                          placeholder="e.g. GLW_Aarav"
                          value={personalForm.displayName}
                          onChange={(e) =>
                            setPersonalForm({ ...personalForm, displayName: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Mobile Number *</label>
                        <Input
                          required
                          placeholder="+91 98XXXXXXXX"
                          value={personalForm.phone}
                          onChange={(e) => setPersonalForm({ ...personalForm, phone: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Date of Birth *</label>
                        <Input
                          required
                          type="date"
                          value={personalForm.dateOfBirth}
                          onChange={(e) =>
                            setPersonalForm({ ...personalForm, dateOfBirth: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Gender (Private)</label>
                        <Select
                          value={personalForm.gender}
                          onChange={(e) =>
                            setPersonalForm({ ...personalForm, gender: e.target.value })
                          }
                        >
                          <option value="">Prefer not to say</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </Select>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={LABEL_CLASS}>City *</label>
                          <Input
                            required
                            placeholder="Mumbai"
                            value={personalForm.city}
                            onChange={(e) =>
                              setPersonalForm({ ...personalForm, city: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>State *</label>
                          <Input
                            required
                            placeholder="Maharashtra"
                            value={personalForm.state}
                            onChange={(e) =>
                              setPersonalForm({ ...personalForm, state: e.target.value })
                            }
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4 border-t border-neutral-200 pt-6 dark:border-neutral-800">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                      02. Institution &amp; Academic Record
                    </h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label className={LABEL_CLASS}>Approved College / Institution *</label>
                        <Select
                          value={personalForm.collegeId}
                          onChange={(e) =>
                            setPersonalForm({ ...personalForm, collegeId: e.target.value })
                          }
                        >
                          <option value="">Select your approved college...</option>
                          {colleges.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.city}, {c.state})
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Course / Degree</label>
                        <Input
                          placeholder="e.g. B.Tech CSE"
                          value={personalForm.course}
                          onChange={(e) =>
                            setPersonalForm({ ...personalForm, course: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Year of Study</label>
                        <Input
                          placeholder="e.g. 2nd Year"
                          value={personalForm.yearOfStudy}
                          onChange={(e) =>
                            setPersonalForm({ ...personalForm, yearOfStudy: e.target.value })
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={LABEL_CLASS}>
                          College Enrollment / Roll Number (Staff-only)
                        </label>
                        <Input
                          placeholder="University roll number for student ID verification"
                          value={personalForm.enrollmentNumber}
                          onChange={(e) =>
                            setPersonalForm({ ...personalForm, enrollmentNumber: e.target.value })
                          }
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4 border-t border-neutral-200 pt-6 dark:border-neutral-800">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                      03. Social Profiles
                    </h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className={LABEL_CLASS}>Discord Username</label>
                        <Input
                          placeholder="e.g. warrior#0001"
                          value={personalForm.discord}
                          onChange={(e) =>
                            setPersonalForm({ ...personalForm, discord: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Instagram Handle</label>
                        <Input
                          placeholder="e.g. @godlike.aarav"
                          value={personalForm.instagram}
                          onChange={(e) =>
                            setPersonalForm({ ...personalForm, instagram: e.target.value })
                          }
                        />
                      </div>
                    </div>
                  </div>

                  {(isUnder18Computed || personalForm.guardianName) && (
                    <div className="space-y-4 rounded-xl border border-amber-500/40 bg-amber-500/5 p-5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-[#f3d383]">
                          04. Guardian Details Required (Under 18)
                        </h3>
                        <Badge tone="warning">Mandatory for Minors</Badge>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className={LABEL_CLASS}>Parent / Guardian Full Name *</label>
                          <Input
                            required={isUnder18Computed}
                            placeholder="Guardian legal name"
                            value={personalForm.guardianName}
                            onChange={(e) =>
                              setPersonalForm({ ...personalForm, guardianName: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Parent / Guardian Phone *</label>
                          <Input
                            required={isUnder18Computed}
                            placeholder="+91 XXXXXXXXXX"
                            value={personalForm.guardianPhone}
                            onChange={(e) =>
                              setPersonalForm({ ...personalForm, guardianPhone: e.target.value })
                            }
                          />
                        </div>
                      </div>
                      <label className="flex items-start gap-2.5 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={personalForm.guardianConsentGiven}
                          onChange={(e) =>
                            setPersonalForm({
                              ...personalForm,
                              guardianConsentGiven: e.target.checked,
                            })
                          }
                          className="mt-0.5 accent-[#c6a15b]"
                        />
                        <span>
                          Parent / guardian confirms consent for the player to participate in GodLike
                          Warriors tournaments under student-safe rules.
                        </span>
                      </label>
                    </div>
                  )}

                  <div className="space-y-4 border-t border-neutral-200 pt-5 dark:border-neutral-800">
                    <label className="flex items-start gap-2.5 rounded-xl border border-neutral-200 p-3.5 text-xs text-neutral-700 dark:border-neutral-800 dark:text-neutral-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={personalForm.acceptedFairPlay}
                        onChange={(e) =>
                          setPersonalForm({ ...personalForm, acceptedFairPlay: e.target.checked })
                        }
                        className="mt-0.5 accent-[#c6a15b]"
                      />
                      <span>
                        I accept the{' '}
                        <span className="font-semibold text-neutral-950 dark:text-white">
                          Fair Play Policy &amp; DPDP Act Data Terms
                        </span>{' '}
                        (one account per person; genuine IDs and in-game UIDs only).
                      </span>
                    </label>

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        disabled={saving}
                        className="gold-gradient text-black font-bold px-6"
                      >
                        {saving ? 'Saving...' : 'Save Account Details'}
                      </Button>
                    </div>
                  </div>
                </form>
              </Card>
            )}

            {/* Tab 2: Identity Proofs */}
            {tab === 'proofs' && (
              <Card className="space-y-6 p-6">
                <div className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
                  <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
                    Section 02 • AES-256-GCM Encrypted Vault
                  </div>
                  <h2 className="font-display text-2xl font-black uppercase tracking-tight">
                    Identity &amp; Student Verification Proofs
                  </h2>
                  <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    Files are stored encrypted at rest. Only you, your institution’s verified College
                    Admin, and Super Admins can view uploaded documents.
                  </p>
                </div>

                <label className="flex items-start gap-3 rounded-xl border border-[#c6a15b]/40 bg-[#c6a15b]/5 p-4 text-xs text-neutral-800 dark:text-neutral-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={proofConsent}
                    onChange={(e) => setProofConsent(e.target.checked)}
                    className="mt-0.5 accent-[#c6a15b]"
                  />
                  <span>
                    <span className="font-bold">Mandatory Upload Consent:</span> I consent to the
                    verification of my identity and student eligibility by authorised College Admins
                    and GodLike Warriors Super Admins under the DPDP Act.
                  </span>
                </label>

                <div className="grid gap-4 sm:grid-cols-2">
                  {PROOF_SLOTS.map((slot) => {
                    const existing = uploadedDocs.find((d: any) => d.category === slot.cat);
                    return (
                      <div
                        key={slot.cat}
                        className="flex flex-col justify-between gap-4 rounded-xl border border-neutral-200 p-4 transition hover:border-[#c6a15b]/70 dark:border-neutral-800"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold">{slot.title}</span>
                            {existing ? (
                              <Badge tone={statusTone(existing.status)}>
                                {formatEnumLabel(existing.status)}
                              </Badge>
                            ) : (
                              <Badge tone={slot.required ? 'warning' : 'neutral'}>
                                {slot.required ? 'Required' : 'Optional'}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-neutral-500 dark:text-neutral-400">
                            {slot.hint}
                          </p>
                        </div>

                        {existing && (
                          <div className="flex items-center justify-between gap-2 rounded-lg bg-neutral-100 px-3 py-2 text-xs dark:bg-neutral-900">
                            <button
                              type="button"
                              onClick={() =>
                                downloadBlob(`/player/proofs/${existing.id}`, existing.originalFilename)
                              }
                              className="inline-flex items-center gap-1.5 truncate font-semibold text-amber-700 hover:underline dark:text-[#f3d383] cursor-pointer"
                            >
                              <FileText className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{existing.originalFilename}</span>
                            </button>
                            <span className="text-[10px] font-bold uppercase text-neutral-400">
                              Encrypted
                            </span>
                          </div>
                        )}

                        <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-neutral-300 px-3 py-2.5 text-xs font-semibold text-neutral-700 transition hover:border-[#c6a15b] hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-950 cursor-pointer">
                          <Upload className="h-3.5 w-3.5 text-[#c6a15b]" />
                          <span>
                            {existing ? 'Replace File (JPG, PNG, PDF)' : 'Choose File (JPG, PNG, PDF)'}
                          </span>
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.pdf"
                            onChange={(e) => uploadProof(slot.cat, e.target.files?.[0])}
                            className="hidden"
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* Tab 3: Game IDs & Roles */}
            {tab === 'games' && (
              <div className="space-y-6">
                <Card className="p-6">
                  <form onSubmit={saveGame} className="space-y-6">
                    <div className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
                      <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
                        Section 03
                      </div>
                      <h2 className="font-display text-2xl font-black uppercase tracking-tight">
                        Add Game ID &amp; In-Game Roles
                      </h2>
                      <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                        Each in-game UID can belong to only one player account across the platform.
                        Once locked for a tournament, IDs cannot be changed.
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className={LABEL_CLASS}>Game Title *</label>
                        <Select
                          value={gameForm.gameId}
                          onChange={(e) => setGameForm({ ...gameForm, gameId: e.target.value })}
                        >
                          {games.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Platform *</label>
                        <Select
                          value={gameForm.platform}
                          onChange={(e) => setGameForm({ ...gameForm, platform: e.target.value })}
                        >
                          <option value="PC">PC</option>
                          <option value="MOBILE">Mobile</option>
                          <option value="CONSOLE">Console</option>
                        </Select>
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Unique In-Game ID / UID *</label>
                        <Input
                          required
                          placeholder="e.g. 5123456789 or RiotID#TAG"
                          value={gameForm.inGameId}
                          onChange={(e) => setGameForm({ ...gameForm, inGameId: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>In-Game Display Name *</label>
                        <Input
                          required
                          placeholder="Exact IGN shown in lobby"
                          value={gameForm.inGameName}
                          onChange={(e) => setGameForm({ ...gameForm, inGameName: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Server / Region</label>
                        <Input
                          placeholder="e.g. India / Mumbai"
                          value={gameForm.serverRegion}
                          onChange={(e) =>
                            setGameForm({ ...gameForm, serverRegion: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Current Rank / Tier</label>
                        <Input
                          placeholder="e.g. Ascendant II / Ace Dominator"
                          value={gameForm.currentRank}
                          onChange={(e) =>
                            setGameForm({ ...gameForm, currentRank: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Primary Role *</label>
                        <Select
                          value={gameForm.primaryRole}
                          onChange={(e) =>
                            setGameForm({ ...gameForm, primaryRole: e.target.value })
                          }
                        >
                          <option value="">Select primary role...</option>
                          {roleChoices.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Secondary Role (Optional)</label>
                        <Select
                          value={gameForm.secondaryRole}
                          onChange={(e) =>
                            setGameForm({ ...gameForm, secondaryRole: e.target.value })
                          }
                        >
                          <option value="">None</option>
                          {roleChoices.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Competitive Experience (Years)</label>
                        <Input
                          placeholder="e.g. 2 years"
                          value={gameForm.yearsExperience}
                          onChange={(e) =>
                            setGameForm({ ...gameForm, yearsExperience: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Profile Screenshot (Recommended)</label>
                        <label className="flex h-10 items-center justify-between rounded-lg border border-neutral-300 px-3 text-xs text-neutral-600 transition hover:border-[#c6a15b] dark:border-neutral-800 dark:bg-black dark:text-neutral-300 cursor-pointer">
                          <span className="truncate">
                            {gameScreenshot ? gameScreenshot.name : 'Upload JPG / PNG showing IGN & UID'}
                          </span>
                          <Upload className="h-3.5 w-3.5 shrink-0 text-[#c6a15b]" />
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png"
                            onChange={(e) => setGameScreenshot(e.target.files?.[0] || null)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button type="submit" className="gold-gradient text-black font-bold px-6">
                        Save Game Profile
                      </Button>
                    </div>
                  </form>
                </Card>

                <div className="grid gap-4 md:grid-cols-2">
                  {playerGames.map((gp: any) => (
                    <Card key={gp.id} className="space-y-3 p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          {gp.game?.logoUrl && (
                            <img
                              src={gp.game.logoUrl}
                              alt={gp.game.name}
                              className="h-9 w-9 rounded-lg border border-neutral-200 bg-neutral-950 p-1 object-contain dark:border-neutral-800" loading="lazy" decoding="async"
                            />
                          )}
                          <div>
                            <div className="text-[11px] font-bold uppercase tracking-widest text-[#c6a15b]">
                              {gp.game?.name || 'Game'} • {formatEnumLabel(gp.platform)}
                            </div>
                            <div className="font-display text-xl font-black">{gp.inGameName}</div>
                          </div>
                        </div>
                        <Badge tone={statusTone(gp.verificationStatus)}>
                          {formatEnumLabel(gp.verificationStatus)}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 gap-2 rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs dark:border-neutral-800 dark:bg-neutral-950">
                        <div>
                          <div className="text-[10px] font-bold uppercase text-neutral-500">UID</div>
                          <div className="font-mono font-semibold">{gp.inGameId}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-neutral-500">
                            Region / Rank
                          </div>
                          <div className="font-semibold">
                            {gp.serverRegion || 'India'}
                            {gp.currentRank ? ` • ${gp.currentRank}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 text-xs">
                        <Badge tone="gold">{gp.primaryRole}</Badge>
                        {gp.secondaryRole && <Badge tone="neutral">{gp.secondaryRole}</Badge>}
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

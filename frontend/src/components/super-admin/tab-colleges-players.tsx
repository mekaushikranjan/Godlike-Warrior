'use client';

import React, { useState } from 'react';
import {
  Building2,
  FileText,
  GitMerge,
  Lock,
  Unlock,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  Plus,
} from 'lucide-react';
import { apiFetch, downloadBlob } from '@/lib/api';
import { formatEnumLabel } from '@/lib/format';
import { Badge, Button, Card, Input, Select, statusTone } from '@/components/ui/primitives';

const LABEL_CLASS =
  'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400';

export function CollegesTab({
  colleges,
  changeRequests,
  users,
  onReload,
  onNotify,
}: {
  colleges: any[];
  changeRequests: any[];
  users: any[];
  onReload: () => Promise<void>;
  onNotify: (msg: string | null, err?: string | null) => void;
}) {
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [reassignTargets, setReassignTargets] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [showMerge, setShowMerge] = useState(false);
  const [mergeForm, setMergeForm] = useState({
    sourceCollegeId: '',
    targetCollegeId: '',
    reason: '',
  });

  async function reviewCollege(
    collegeId: string,
    status: 'APPROVED' | 'NEEDS_INFORMATION' | 'REJECTED' | 'SUSPENDED'
  ) {
    const reason = (reasons[collegeId] || '').trim();
    if (reason.length < 3) {
      onNotify(null, 'Enter a written review reason (at least 3 characters) before submitting.');
      return;
    }
    onNotify(null, null);
    try {
      await apiFetch(`/colleges/admin/${collegeId}/review`, {
        method: 'POST',
        body: JSON.stringify({ status, reason }),
      });
      onNotify(`College status updated to ${formatEnumLabel(status)}.`);
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function reassignAdmin(collegeId: string) {
    const newAdminUserId = reassignTargets[collegeId] || '';
    const reason = (reasons[collegeId] || 'Admin reassigned by Super Admin').trim();
    onNotify(null, null);
    try {
      await apiFetch(`/colleges/admin/${collegeId}/reassign-admin`, {
        method: 'POST',
        body: JSON.stringify({ newAdminUserId: newAdminUserId || null, reason }),
      });
      onNotify('College administrator updated.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function mergeColleges(e: React.FormEvent) {
    e.preventDefault();
    onNotify(null, null);
    try {
      await apiFetch('/colleges/admin/merge', {
        method: 'POST',
        body: JSON.stringify(mergeForm),
      });
      setMergeForm({ sourceCollegeId: '', targetCollegeId: '', reason: '' });
      setShowMerge(false);
      onNotify('Duplicate college merged successfully.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function reviewChangeRequest(reqId: string, approve: boolean) {
    onNotify(null, null);
    try {
      await apiFetch(`/colleges/admin/change-requests/${reqId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          approve,
          reason: approve ? 'Approved by Super Admin' : 'Rejected by Super Admin',
        }),
      });
      onNotify(`Change request ${approve ? 'approved' : 'rejected'}.`);
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  const filteredColleges = colleges.filter((c) => {
    if (statusFilter === 'PENDING') {
      if (!['SUBMITTED', 'UNDER_REVIEW', 'NEEDS_INFORMATION'].includes(c.status)) return false;
    } else if (statusFilter !== 'ALL' && c.status !== statusFilter) {
      return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.name?.toLowerCase().includes(q) ||
        c.city?.toLowerCase().includes(q) ||
        c.state?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {changeRequests.length > 0 && (
        <Card className="space-y-3 border-[#c6a15b]/40 p-6">
          <h3 className="font-display text-xl font-black uppercase">
            Pending Institution Edit Requests ({changeRequests.length})
          </h3>
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {changeRequests.map((cr) => (
              <div
                key={cr.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div>
                  <div className="font-bold">{cr.college?.name}</div>
                  <div className="mt-1 font-mono text-[11px] text-neutral-500">
                    {JSON.stringify(cr.requestedFields)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => reviewChangeRequest(cr.id, true)}>
                    Approve Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => reviewChangeRequest(cr.id, false)}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4 dark:border-neutral-800">
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-950">
            {[
              { id: 'ALL', label: `All (${colleges.length})` },
              { id: 'PENDING', label: 'Needs Review' },
              { id: 'APPROVED', label: 'Approved' },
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

          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="w-56"
              placeholder="Search college or city..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowMerge(!showMerge)}
            >
              <GitMerge className="h-3.5 w-3.5 text-[#c6a15b]" />
              {showMerge ? 'Close Merge' : 'Merge Duplicates'}
            </Button>
          </div>
        </div>

        {showMerge && (
          <form
            onSubmit={mergeColleges}
            className="grid gap-3 rounded-xl border border-[#c6a15b]/40 bg-[#c6a15b]/5 p-4 sm:grid-cols-4 sm:items-end"
          >
            <div>
              <label className={LABEL_CLASS}>Source (Will Suspend)</label>
              <Select
                required
                value={mergeForm.sourceCollegeId}
                onChange={(e) => setMergeForm({ ...mergeForm, sourceCollegeId: e.target.value })}
              >
                <option value="">Select duplicate...</option>
                {colleges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.city})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Target (Keep Active)</label>
              <Select
                required
                value={mergeForm.targetCollegeId}
                onChange={(e) => setMergeForm({ ...mergeForm, targetCollegeId: e.target.value })}
              >
                <option value="">Select canonical...</option>
                {colleges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.city})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Reason *</label>
              <Input
                required
                placeholder="Duplicate campus entry"
                value={mergeForm.reason}
                onChange={(e) => setMergeForm({ ...mergeForm, reason: e.target.value })}
              />
            </div>
            <Button type="submit" className="gold-gradient font-bold text-black">
              Merge Colleges
            </Button>
          </form>
        )}

        {filteredColleges.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-300 p-10 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
            No institutions match the current filter.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredColleges.map((c) => (
              <div
                key={c.id}
                className="space-y-4 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Building2 className="h-4 w-4 text-[#c6a15b]" />
                      <span className="font-display text-xl font-black uppercase">{c.name}</span>
                      <Badge tone={statusTone(c.status)}>{formatEnumLabel(c.status)}</Badge>
                      <Badge tone="neutral">{formatEnumLabel(c.type)}</Badge>
                    </div>
                    <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                      {c.city}, {c.state} • Affiliated: {c.affiliatedUniversity || 'N/A'} • Players:{' '}
                      {c._count?.players ?? 0} • Teams: {c._count?.teams ?? 0}
                    </div>
                    <div className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
                      Admin:{' '}
                      <span className="font-semibold">
                        {c.adminUser ? `${c.adminUser.name} (${c.adminUser.email})` : 'Unassigned'}
                      </span>{' '}
                      • Principal: {c.principalName || 'N/A'} ({c.principalContact || 'N/A'})
                    </div>
                  </div>
                </div>

                {c.documents?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {c.documents.map((doc: any) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() =>
                          downloadBlob(`/colleges/documents/${doc.id}`, doc.originalFilename)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:border-[#c6a15b] dark:border-neutral-700 dark:bg-neutral-950 dark:text-[#f3d383] cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        {formatEnumLabel(doc.category)}: {doc.originalFilename}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    className="min-w-[220px] flex-1"
                    placeholder="Written reason for approval / action required / rejection..."
                    value={reasons[c.id] ?? c.registrations?.[0]?.decisionReason ?? ''}
                    onChange={(e) => setReasons({ ...reasons, [c.id]: e.target.value })}
                  />
                  <Button size="sm" onClick={() => reviewCollege(c.id, 'APPROVED')}>
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => reviewCollege(c.id, 'NEEDS_INFORMATION')}
                  >
                    Needs Info
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => reviewCollege(c.id, 'REJECTED')}>
                    Reject
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => reviewCollege(c.id, 'SUSPENDED')}
                  >
                    Suspend
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-3 text-xs dark:border-neutral-800">
                  <span className="font-semibold text-neutral-500">Reassign Admin:</span>
                  <Select
                    className="w-64"
                    value={reassignTargets[c.id] ?? c.adminUserId ?? ''}
                    onChange={(e) =>
                      setReassignTargets({ ...reassignTargets, [c.id]: e.target.value })
                    }
                  >
                    <option value="">Unassigned (Claimable)</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.email || u.phone})
                      </option>
                    ))}
                  </Select>
                  <Button size="sm" variant="outline" onClick={() => reassignAdmin(c.id)}>
                    Assign
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function PlayersTeamsTab({
  players,
  playerDocs,
  teams,
  onReload,
  onNotify,
}: {
  players: any[];
  playerDocs: any[];
  teams: any[];
  onReload: () => Promise<void>;
  onNotify: (msg: string | null, err?: string | null) => void;
}) {
  const [subTab, setSubTab] = useState<'proofs' | 'players' | 'teams'>('proofs');
  const [search, setSearch] = useState('');
  const [docReasons, setDocReasons] = useState<Record<string, string>>({});
  const [playerReasons, setPlayerReasons] = useState<Record<string, string>>({});

  async function reviewDoc(docId: string, status: 'VERIFIED' | 'REJECTED' | 'EXPIRED') {
    onNotify(null, null);
    try {
      await apiFetch(`/super-admin/player-documents/${docId}/review`, {
        method: 'POST',
        body: JSON.stringify({ status, reason: docReasons[docId] || '' }),
      });
      onNotify(`Player document marked as ${formatEnumLabel(status)}.`);
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function verifyPlayer(playerId: string, status: 'VERIFIED' | 'REJECTED' | 'SUSPENDED') {
    onNotify(null, null);
    try {
      await apiFetch(`/players/${playerId}/verify`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          reason: playerReasons[playerId] || `Marked ${formatEnumLabel(status)} by Super Admin`,
        }),
      });
      onNotify(`Player status updated to ${formatEnumLabel(status)}.`);
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function toggleLockTeam(teamId: string, locked: boolean) {
    onNotify(null, null);
    try {
      await apiFetch(`/teams/${teamId}/lock`, {
        method: 'POST',
        body: JSON.stringify({ locked }),
      });
      onNotify(locked ? 'Team roster locked.' : 'Team roster unlocked.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function disbandTeam(teamId: string) {
    onNotify(null, null);
    try {
      await apiFetch(`/teams/${teamId}/disband`, { method: 'POST' });
      onNotify('Team disbanded.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  const q = search.toLowerCase().trim();
  const filteredDocs = q
    ? playerDocs.filter(
        (d) =>
          d.user?.name?.toLowerCase().includes(q) ||
          d.user?.email?.toLowerCase().includes(q) ||
          d.user?.displayName?.toLowerCase().includes(q)
      )
    : playerDocs;

  const filteredPlayers = q
    ? players.filter(
        (p) =>
          p.fullName?.toLowerCase().includes(q) ||
          p.email?.toLowerCase().includes(q) ||
          p.college?.name?.toLowerCase().includes(q)
      )
    : players;

  const filteredTeams = q
    ? teams.filter(
        (t) =>
          t.name?.toLowerCase().includes(q) ||
          t.college?.name?.toLowerCase().includes(q) ||
          t.game?.name?.toLowerCase().includes(q)
      )
    : teams;

  return (
    <Card className="space-y-5 p-6">
      {/* Unified Sub-Tab Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-950">
          {[
            { id: 'proofs' as const, label: `Identity Proofs (${playerDocs.length})`, icon: ShieldCheck },
            { id: 'players' as const, label: `Players (${players.length})`, icon: UserCheck },
            { id: 'teams' as const, label: `Teams (${teams.length})`, icon: Users },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                subTab === t.id
                  ? 'gold-gradient text-black'
                  : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
        </div>

        <Input
          className="w-64"
          placeholder="Filter by name, email, or college..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {subTab === 'proofs' && (
        <>
          {filteredDocs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-300 p-10 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
              No student identity proofs found.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredDocs.map((d) => (
                <div
                  key={d.id}
                  className="space-y-3 rounded-xl border border-neutral-200 p-4 text-xs dark:border-neutral-800"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-neutral-900 dark:text-white">
                          {d.user?.displayName || d.user?.name}
                        </span>
                        <Badge tone="gold">{formatEnumLabel(d.category)}</Badge>
                        <Badge tone={statusTone(d.status)}>{formatEnumLabel(d.status)}</Badge>
                      </div>
                      <div className="mt-1 text-neutral-500 dark:text-neutral-400">
                        {d.user?.email} • College:{' '}
                        {d.user?.playerProfile?.college?.name || 'Not selected'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadBlob(`/player/proofs/${d.id}`, d.originalFilename)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 font-semibold text-amber-700 hover:border-[#c6a15b] dark:border-neutral-700 dark:text-[#f3d383] cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Inspect Encrypted File
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      className="min-w-[200px] flex-1"
                      placeholder="Verification / rejection reason..."
                      value={docReasons[d.id] ?? d.rejectionReason ?? ''}
                      onChange={(e) => setDocReasons({ ...docReasons, [d.id]: e.target.value })}
                    />
                    <Button size="sm" onClick={() => reviewDoc(d.id, 'VERIFIED')}>
                      Verify
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => reviewDoc(d.id, 'REJECTED')}>
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {subTab === 'players' && (
        <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {filteredPlayers.length === 0 ? (
            <div className="py-10 text-center text-xs text-neutral-500">No players found.</div>
          ) : (
            filteredPlayers.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-neutral-900 dark:text-white">{p.fullName}</span>
                    <Badge tone={statusTone(p.verificationStatus)}>
                      {formatEnumLabel(p.verificationStatus)}
                    </Badge>
                  </div>
                  <div className="text-neutral-500 dark:text-neutral-400">
                    {p.email} • {p.college?.name || 'No college'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    className="w-44"
                    placeholder="Reason..."
                    value={playerReasons[p.id] ?? ''}
                    onChange={(e) =>
                      setPlayerReasons({ ...playerReasons, [p.id]: e.target.value })
                    }
                  />
                  <Button size="sm" onClick={() => verifyPlayer(p.id, 'VERIFIED')}>
                    Verify
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => verifyPlayer(p.id, 'SUSPENDED')}>
                    Suspend
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'teams' && (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredTeams.length === 0 ? (
            <div className="col-span-2 py-10 text-center text-xs text-neutral-500">
              No teams found.
            </div>
          ) : (
            filteredTeams.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 p-3.5 text-xs dark:border-neutral-800"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-bold text-neutral-900 dark:text-white">
                      {t.name}
                    </span>
                    {t.rosterLocked && <Badge tone="warning">Locked</Badge>}
                  </div>
                  <div className="text-neutral-500 dark:text-neutral-400">
                    {t.college?.name} • {t.game?.shortCode} • {t.members?.length ?? 0} members
                  </div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => toggleLockTeam(t.id, !t.rosterLocked)}
                    title={t.rosterLocked ? 'Unlock roster' : 'Lock roster'}
                  >
                    {t.rosterLocked ? (
                      <Unlock className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => disbandTeam(t.id)}
                    title="Disband team"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </Card>
  );
}

export function UsersStaffTab({
  users,
  onReload,
  onNotify,
}: {
  users: any[];
  onReload: () => Promise<void>;
  onNotify: (msg: string | null, err?: string | null) => void;
}) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [showCreateStaff, setShowCreateStaff] = useState(false);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [newStaff, setNewStaff] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    reason: 'Appointed by Super Admin',
  });

  async function changeRole(userId: string, role: string) {
    onNotify(null, null);
    try {
      await apiFetch(`/super-admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({
          role,
          reason: reasons[userId] || `Role updated to ${formatEnumLabel(role)}`,
        }),
      });
      onNotify(`User role updated to ${formatEnumLabel(role)}.`);
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function toggleSuspend(userId: string, suspend: boolean) {
    onNotify(null, null);
    try {
      await apiFetch(`/super-admin/users/${userId}/suspend`, {
        method: 'PATCH',
        body: JSON.stringify({
          suspend,
          reason:
            reasons[userId] ||
            (suspend ? 'Suspended by Super Admin' : 'Reinstated by Super Admin'),
        }),
      });
      onNotify(suspend ? 'User account suspended.' : 'User account reinstated.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  async function createStaff(e: React.FormEvent) {
    e.preventDefault();
    onNotify(null, null);
    try {
      await apiFetch('/super-admin/staff', {
        method: 'POST',
        body: JSON.stringify({ ...newStaff, role: 'SUPER_ADMIN' }),
      });
      setNewStaff({
        name: '',
        email: '',
        phone: '',
        password: '',
        reason: 'Appointed by Super Admin',
      });
      setShowCreateStaff(false);
      onNotify('New Super Admin staff account created.');
      await onReload();
    } catch (e: any) {
      onNotify(null, e.message);
    }
  }

  const filtered = users.filter((u) => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      u.name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.displayName?.toLowerCase().includes(q)
    );
  });

  return (
    <Card className="space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-950">
          {[
            { id: 'ALL', label: `All (${users.length})` },
            { id: 'SUPER_ADMIN', label: 'Super Admins' },
            { id: 'COLLEGE_ADMIN', label: 'College Admins' },
            { id: 'PLAYER', label: 'Players' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setRoleFilter(f.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                roleFilter === f.id
                  ? 'gold-gradient text-black'
                  : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="w-60"
            placeholder="Search name, email, gamer tag..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Button
            type="button"
            size="sm"
            className="gold-gradient font-bold text-black"
            onClick={() => setShowCreateStaff(!showCreateStaff)}
          >
            <Plus className="h-3.5 w-3.5" />
            {showCreateStaff ? 'Close Form' : 'New Super Admin'}
          </Button>
        </div>
      </div>

      {showCreateStaff && (
        <form
          onSubmit={createStaff}
          className="grid gap-3 rounded-xl border border-[#c6a15b]/40 bg-[#c6a15b]/5 p-4 sm:grid-cols-2 lg:grid-cols-5"
        >
          <Input
            required
            placeholder="Full Name *"
            value={newStaff.name}
            onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
          />
          <Input
            required
            type="email"
            placeholder="Email *"
            value={newStaff.email}
            onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
          />
          <Input
            placeholder="Phone (Optional)"
            value={newStaff.phone}
            onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })}
          />
          <Input
            required
            type="password"
            placeholder="Temp Password *"
            value={newStaff.password}
            onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
          />
          <Button type="submit" className="gold-gradient font-bold text-black">
            Create Account
          </Button>
        </form>
      )}

      <div className="divide-y divide-neutral-200 max-h-[600px] overflow-y-auto dark:divide-neutral-800">
        {filtered.map((u) => (
          <div
            key={u.id}
            className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-xs"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-neutral-900 dark:text-white">{u.name}</span>
                <Badge tone={u.role === 'SUPER_ADMIN' ? 'gold' : 'neutral'}>
                  {formatEnumLabel(u.role)}
                </Badge>
                {u.isSuspended && <Badge tone="danger">Suspended</Badge>}
                {u.totpEnabled && <Badge tone="success">2FA</Badge>}
              </div>
              <div className="mt-0.5 text-neutral-500 dark:text-neutral-400">
                {u.email || u.phone}
                {u.collegeAdminOf ? ` • Admin of ${u.collegeAdminOf.name}` : ''}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                className="w-40"
                placeholder="Audit reason..."
                value={reasons[u.id] ?? ''}
                onChange={(e) => setReasons({ ...reasons, [u.id]: e.target.value })}
              />
              <Select
                className="w-36"
                value={u.role}
                onChange={(e) => changeRole(u.id, e.target.value)}
              >
                <option value="PLAYER">Player</option>
                <option value="COLLEGE_ADMIN">College Admin</option>
                <option value="SUPER_ADMIN">Super Admin</option>
              </Select>
              <Button
                size="sm"
                variant={u.isSuspended ? 'outline' : 'danger'}
                onClick={() => toggleSuspend(u.id, !u.isSuspended)}
              >
                {u.isSuspended ? 'Reinstate' : 'Suspend'}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

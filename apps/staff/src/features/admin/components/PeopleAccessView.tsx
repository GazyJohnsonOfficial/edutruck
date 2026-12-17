/* eslint-disable @typescript-eslint/ban-ts-comment -- verbatim reference port, see below */
// @ts-nocheck - verbatim port of reference admin UI (was compiled without strict mode)
import { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  Shield,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type {
  ActiveUserSession,
  AuditLogEntry,
  GuardianRecord,
  RoleChangeRequest,
  RoleDefinition,
  SchoolClass,
  StaffMember,
  SubjectAssignment,
  UserAccount,
} from '../data/schoolData';
import { todayLabel } from '../data/schoolData';

interface PeopleAccessViewProps {
  initialSubTab?: string | undefined;
  staff: StaffMember[];
  users: UserAccount[];
  roles: RoleDefinition[];
  roleRequests: RoleChangeRequest[];
  activeSessions: ActiveUserSession[];
  classes: SchoolClass[];
  subjects: SubjectAssignment[];
  guardians: GuardianRecord[];
  auditLogs: AuditLogEntry[];
  currentUserName?: string | undefined;
  onInviteUser: (user: UserAccount) => void;
  onToggleUserStatus: (id: string) => void;
  onAssignUserRole: (userId: string, roleName: string, scope: string, coverDates?: string) => void;
  onResetUserMfa: (id: string) => void;
  onRevokeAllUserSessions: (userId: string, userName: string) => void;
  onResolveRoleRequest: (id: string, action: 'Approve' | 'Reject' | 'Send to Owner') => void;
  onCreateRole: (newRole: RoleDefinition) => void;
  onToggleRolePermission: (roleId: string, permKey: string) => void;
  onAssignTeacherSubject: (subjectId: string, teacherName: string) => void;
  onUpdateGuardianAppStatus: (id: string, status: GuardianRecord['appStatus']) => void;
  onLogAction: (module: AuditLogEntry['module'], action: string, detail: string) => void;
  onToast: (msg: string) => void;
}

type PeopleSubTab = 'staff' | 'users' | 'roles' | 'parents' | 'access-review' | 'audit';

export function PeopleAccessView({
  initialSubTab,
  staff,
  users,
  roles,
  roleRequests,
  activeSessions,
  classes,
  subjects,
  guardians,
  auditLogs,
  currentUserName,
  onInviteUser,
  onToggleUserStatus,
  onAssignUserRole,
  onResetUserMfa,
  onRevokeAllUserSessions,
  onResolveRoleRequest,
  onCreateRole,
  onToggleRolePermission,
  onAssignTeacherSubject,
  onUpdateGuardianAppStatus,
  onLogAction,
  onToast,
}: PeopleAccessViewProps) {
  const [subTab, setSubTab] = useState<PeopleSubTab>(
    initialSubTab === 'staff' ? 'staff' : initialSubTab === 'roles' ? 'roles' : 'users'
  );

  // Invite form
  const [invName, setInvName] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invRole, setInvRole] = useState('Teacher');
  const [invScope, setInvScope] = useState('');
  const [invCoverDates, setInvCoverDates] = useState('');

  // Inline user role reassignment
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserRole, setEditUserRole] = useState('Teacher');
  const [editUserScope, setEditUserScope] = useState('');
  const [editUserCover, setEditUserCover] = useState('');

  // Custom role creator (strictly safe-limit permissions)
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [newRolePerms, setNewRolePerms] = useState<Record<string, boolean>>({
    'marks.enter': true,
    'attendance.mark': true,
    'students.edit': false,
    'notices.send': false,
  });

  // Audit filters
  const [auditUserFilter, setAuditUserFilter] = useState('All');
  const [auditModuleFilter, setAuditModuleFilter] = useState('All');
  const [auditActionFilter, setAuditActionFilter] = useState('All');
  const [auditSearch, setAuditSearch] = useState('');

  // Access review checklist & saved history
  const [reviewChecked, setReviewChecked] = useState<Record<string, boolean>>({
    adminCount: true,
    mfaEnforced: true,
    tempCover: false,
  });
  const [accessReviewHistory, setAccessReviewHistory] = useState<
    { id: string; date: string; reviewer: string; summary: string }[]
  >([
    {
      id: 'rev-1',
      date: 'Sep 14, 2026 · 11:20 AM',
      reviewer: currentUserName ?? 'Administrator',
      summary: 'Term 1 Opening Access Review — Admin count (1), MFA enforced, 2 cover scopes verified.',
    },
  ]);

  const uniqueAuditUsers = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.user))),
    [auditLogs]
  );

  const uniqueAuditActions = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.action))).sort(),
    [auditLogs]
  );

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((l) => {
      const matchUser = auditUserFilter === 'All' || l.user === auditUserFilter;
      const matchMod = auditModuleFilter === 'All' || l.module === auditModuleFilter;
      const matchAct = auditActionFilter === 'All' || l.action === auditActionFilter;
      const matchQ =
        !q ||
        l.action.toLowerCase().includes(q) ||
        l.detail.toLowerCase().includes(q);
      return matchUser && matchMod && matchAct && matchQ;
    });
  }, [auditLogs, auditUserFilter, auditModuleFilter, auditActionFilter, auditSearch]);

  const handleExportAudit = () => {
    const csv = [
      'Timestamp,User,Module,Action,Detail',
      ...filteredLogs.map(
        (l) => `"${l.timestamp}","${l.user}","${l.module}","${l.action}","${l.detail}"`
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'scholaris-audit-log.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onLogAction('Users & Roles', 'Exported Audit Log', `Exported ${filteredLogs.length} audit entries`);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-[#E4E7EC] overflow-x-auto">
        {(
          [
            { id: 'users', label: 'Users & Invites' },
            { id: 'staff', label: 'Staff Directory' },
            { id: 'roles', label: 'Roles & Safe Limits' },
            { id: 'parents', label: 'Parent Accounts' },
            { id: 'access-review', label: 'Access Review' },
            { id: 'audit', label: `Audit Log (${auditLogs.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              subTab === t.id
                ? 'bg-[#0F172A] text-white'
                : 'text-[#64748B] hover:bg-[#F3F4F8] hover:text-[#0F172A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. USERS & INVITES */}
      {subTab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-8 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <h2 className="text-[16px] font-semibold text-[#111827]">System Users & Security</h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5 mb-4">
              Manage account status, MFA verification, password resets, and active sessions.
            </p>

            <div className="space-y-3">
              {users.map((u) => {
                const isOnlyAdmin =
                  u.role === 'Administrator' &&
                  users.filter((x) => x.role === 'Administrator' && x.status === 'Active').length <= 1;
                return (
                  <div
                    key={u.id}
                    className="p-4 rounded-[16px] border border-[#ECEEF2] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="w-full space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[14px] font-semibold text-[#111827]">{u.name}</span>
                            <span className="px-2 py-0.5 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-[11px] font-medium">
                              {u.role}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                u.status === 'Active'
                                  ? 'bg-[#ECFDF5] text-[#059669]'
                                  : u.status === 'Invited'
                                  ? 'bg-[#EEF2FF] text-[#4F46E5]'
                                  : 'bg-[#FFF1F2] text-[#E11D48]'
                              }`}
                            >
                              {u.status}
                            </span>
                          </div>
                          <p className="text-[12px] text-[#6B7280] mt-0.5">
                            {u.email} · Scope: {u.scope} · Last sign-in: {u.lastSignIn}
                          </p>
                          <p className="text-[11.5px] mt-0.5">
                            MFA:{' '}
                            <strong className={u.mfaEnabled ? 'text-[#059669]' : 'text-[#D97706]'}>
                              {u.mfaEnabled ? 'Enabled' : 'Pending First Sign-in'}
                            </strong>
                            {u.coverDates ? ` · Cover: ${u.coverDates}` : ''}
                            {(() => {
                              const userSess = activeSessions.filter((s) => s.userId === u.id);
                              if (userSess.length === 0) return ' · 0 active sessions';
                              return ` · ${userSess.length} active session(s): ${userSess[0].device}`;
                            })()}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (editingUserId === u.id) {
                                setEditingUserId(null);
                              } else {
                                setEditingUserId(u.id);
                                setEditUserRole(u.role);
                                setEditUserScope(u.scope);
                                setEditUserCover(u.coverDates ?? '');
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-full bg-[#F1EFFD] hover:bg-[#E4DFFE] text-[11.5px] font-medium text-[#5B3DF5] cursor-pointer"
                          >
                            {editingUserId === u.id ? 'Close' : 'Role / Scope'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onLogAction('Users & Roles', 'Password Reset Sent', `Sent reset link to ${u.email}`);
                              onToast(`Password reset sent to ${u.email}`);
                            }}
                            title="Send password reset"
                            className="px-2.5 py-1.5 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[11.5px] font-medium text-[#374151] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <KeyRound className="w-3 h-3" />
                            Reset PW
                          </button>
                          <button
                            type="button"
                            onClick={() => onResetUserMfa(u.id)}
                            title="Reset MFA after identity check"
                            className="px-2.5 py-1.5 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[11.5px] font-medium text-[#374151] cursor-pointer"
                          >
                            Reset MFA
                          </button>
                          <button
                            type="button"
                            onClick={() => onRevokeAllUserSessions(u.id, u.name)}
                            className="px-2.5 py-1.5 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[11.5px] font-medium text-[#374151] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <LogOut className="w-3 h-3" />
                            Revoke
                          </button>
                          <button
                            type="button"
                            disabled={isOnlyAdmin}
                            onClick={() => onToggleUserStatus(u.id)}
                            className={`px-3 py-1.5 rounded-full text-[11.5px] font-medium ${
                              isOnlyAdmin
                                ? 'bg-[#F4F5F8] text-[#9CA3AF] cursor-not-allowed'
                                : u.status === 'Deactivated'
                                ? 'bg-[#ECFDF5] text-[#059669] cursor-pointer'
                                : 'bg-[#FFF1F2] text-[#E11D48] cursor-pointer'
                            }`}
                          >
                            {isOnlyAdmin
                              ? 'Last Admin Protected'
                              : u.status === 'Deactivated'
                              ? 'Reactivate'
                              : 'Deactivate'}
                          </button>
                        </div>
                      </div>

                      {editingUserId === u.id && (
                        <div className="p-3 rounded-[12px] bg-[#F4F5F8] grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                          <select
                            value={editUserRole}
                            onChange={(e) => setEditUserRole(e.target.value)}
                            className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
                          >
                            {roles.map((r) => (
                              <option key={r.id} value={r.name}>
                                {r.name}
                              </option>
                            ))}
                            <option value="Temporary Cover">Temporary Cover</option>
                          </select>
                          <input
                            type="text"
                            value={editUserScope}
                            onChange={(e) => setEditUserScope(e.target.value)}
                            placeholder="Class / subject scope"
                            className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
                          />
                          <input
                            type="text"
                            value={editUserCover}
                            onChange={(e) => setEditUserCover(e.target.value)}
                            placeholder="Cover dates (optional)"
                            className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              onAssignUserRole(
                                u.id,
                                editUserRole,
                                editUserScope.trim() || u.scope,
                                editUserCover.trim() || undefined
                              );
                              setEditingUserId(null);
                            }}
                            className="px-3 py-1.5 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium cursor-pointer"
                          >
                            Save Assignment
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="lg:col-span-4 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <h2 className="text-[16px] font-semibold text-[#111827] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#6C47FF]" />
              Invite & Onboarding
            </h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5 mb-4">
              Invited users set their password and MFA on first sign-in.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!invName.trim() || !invEmail.trim()) {
                  onToast('Enter full name and email to invite.');
                  return;
                }
                onInviteUser({
                  id: `u-${Date.now()}`,
                  name: invName.trim(),
                  email: invEmail.trim(),
                  role: invRole,
                  scope: invScope.trim() || 'Assigned Classes',
                  status: 'Invited',
                  lastSignIn: 'Pending setup',
                  mfaEnabled: false,
                  coverDates: invCoverDates.trim() || undefined,
                });
                setInvName('');
                setInvEmail('');
                setInvCoverDates('');
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  placeholder="e.g. Mr. Daniel Owusu"
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={invEmail}
                  onChange={(e) => setInvEmail(e.target.value)}
                  placeholder="name@school.edu"
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Role
                </label>
                <select
                  value={invRole}
                  onChange={(e) => setInvRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                >
                  <option value="Teacher">Teacher</option>
                  <option value="Head of Dept">Head of Dept</option>
                  <option value="Temporary Cover">Temporary Cover</option>
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Class / Subject Scope
                </label>
                <input
                  type="text"
                  value={invScope}
                  onChange={(e) => setInvScope(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Temporary Cover Dates (Optional)
                </label>
                <input
                  type="text"
                  value={invCoverDates}
                  onChange={(e) => setInvCoverDates(e.target.value)}
                  placeholder="e.g. Jan 11 – Jan 25, 2027"
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-full bg-[#0D0C22] text-white text-[13px] font-medium cursor-pointer"
              >
                Send Invitation
              </button>
            </form>
          </section>
        </div>
      )}

      {/* 2. STAFF DIRECTORY & TEACHER ASSIGNMENTS */}
      {subTab === 'staff' && (
        <div className="space-y-4">
          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#111827]">Staff Directory</h2>
                <p className="text-[12px] text-[#6B7280]">
                  Teaching and administrative roster with today&apos;s duty status.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToast('Opened HR Staff Records Portal in read-only sync mode')}
                className="px-3.5 py-2 rounded-full bg-[#F4F5F8] text-[12px] font-medium text-[#374151] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                HR Records Sync
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {staff.map((stf) => (
                <div key={stf.id} className="p-4 rounded-[16px] border border-[#ECEEF2]">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-[14px] font-semibold text-[#111827]">{stf.name}</h3>
                      <p className="text-[12px] text-[#6B7280]">
                        {stf.title} · {stf.department}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                        stf.status === 'On Duty'
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : 'bg-[#FFF1F2] text-[#E11D48]'
                      }`}
                    >
                      {stf.status}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#4B5563] mt-3">{stf.email}</p>
                  <p className="text-[11.5px] text-[#6B7280] tabular-nums">{stf.phone}</p>
                  <p className="text-[11.5px] text-[#6C47FF] mt-2 font-medium">
                    Assigned: {stf.classes.join(', ')}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-[15px] font-semibold text-[#111827]">
                  Teacher Class & Subject Assignments ({classes.length} Classes)
                </h3>
                <p className="text-[12px] text-[#6B7280]">
                  Reassign class subjects across teachers; changes sync immediately to Staff Directory and Marks Monitor.
                </p>
              </div>
            </div>
            <div className="divide-y divide-[#F3F4F6] text-[13px]">
              {subjects.map((sub) => (
                <div
                  key={sub.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-[#111827]">
                      {sub.className} · {sub.name}{' '}
                      <span className="text-[11px] text-[#6B7280] font-normal">({sub.code})</span>
                    </p>
                    <p className="text-[11.5px] text-[#6B7280]">
                      {sub.type} · Weight {sub.weighting}%
                    </p>
                  </div>
                  <select
                    value={sub.teacher}
                    onChange={(e) => onAssignTeacherSubject(sub.id, e.target.value)}
                    className="px-3 py-1.5 rounded-full bg-[#F4F5F8] text-[12px] font-medium text-[#111827] cursor-pointer"
                  >
                    {staff.map((stf) => (
                      <option key={stf.id} value={stf.name}>
                        {stf.name}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* 3. ROLES & SAFE LIMITS */}
      {subTab === 'roles' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {roles.map((role) => (
              <section
                key={role.id}
                className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90"
              >
                <div className="flex items-start justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[#111827] flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[#6C47FF]" />
                      {role.name}
                    </h2>
                    <p className="text-[12px] text-[#6B7280] mt-0.5">{role.description}</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F4F5F8] text-[11px] font-medium tabular-nums">
                    {role.userCount} user(s)
                  </span>
                </div>

                <div className="space-y-2.5">
                  {role.permissions.map((perm) => {
                    const lockedBySafeLimit = !perm.adminHolds || perm.requiresOwnerApproval;
                    return (
                      <div
                        key={perm.key}
                        className="p-3 rounded-[12px] bg-[#F4F5F8] flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-[12.5px] font-medium text-[#111827]">{perm.label}</p>
                          {lockedBySafeLimit && (
                            <p className="text-[11px] text-[#D97706] flex items-center gap-1 mt-0.5">
                              <Lock className="w-3 h-3" />
                              Requires Owner Approval (Safe Limit)
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={lockedBySafeLimit || role.isSystemAdmin}
                          onClick={() => onToggleRolePermission(role.id, perm.key)}
                          className={`px-3 py-1 rounded-full text-[11.5px] font-medium ${
                            lockedBySafeLimit || role.isSystemAdmin
                              ? 'bg-white text-[#9CA3AF] cursor-not-allowed'
                              : perm.enabled
                              ? 'bg-[#059669] text-white cursor-pointer'
                              : 'bg-white text-[#4B5563] cursor-pointer'
                          }`}
                        >
                          {perm.enabled ? 'Allowed' : 'Restricted'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <h3 className="text-[15px] font-semibold text-[#111827]">
              Create Custom Role (Within Safe Limits)
            </h3>
            <p className="text-[12px] text-[#6B7280] mt-0.5 mb-3">
              Administrators can create custom roles using operational permissions they already hold. Finance verification and Owner-locked privileges remain excluded.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <input
                type="text"
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
                placeholder="Role name (e.g. Exam Coordinator)"
                className="px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
              />
              <input
                type="text"
                value={newRoleDesc}
                onChange={(e) => setNewRoleDesc(e.target.value)}
                placeholder="Role description & scope"
                className="px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
              {[
                { key: 'marks.enter', label: 'Enter & Submit Subject Marks', safe: true },
                { key: 'attendance.mark', label: 'Mark Daily / Period Attendance', safe: true },
                { key: 'students.edit', label: 'Edit Student Details & Guardians', safe: true },
                { key: 'notices.send', label: 'Send Class Notices', safe: true },
                { key: 'fees.verify', label: 'Verify Fee Payments (Accountant Only)', safe: false },
                { key: 'term.unlock', label: 'Unlock Locked Term (Owner Only)', safe: false },
              ].map((perm) => (
                <label
                  key={perm.key}
                  className={`p-3 rounded-[12px] flex items-center justify-between text-[12.5px] ${
                    perm.safe
                      ? 'bg-[#F4F5F8] text-[#111827] cursor-pointer'
                      : 'bg-[#FAFBFD] text-[#9CA3AF] cursor-not-allowed'
                  }`}
                >
                  <span>{perm.label}</span>
                  {perm.safe ? (
                    <input
                      type="checkbox"
                      checked={Boolean(newRolePerms[perm.key])}
                      onChange={(e) =>
                        setNewRolePerms((prev) => ({ ...prev, [perm.key]: e.target.checked }))
                      }
                    />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-[#D97706]" />
                  )}
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                if (!newRoleName.trim()) {
                  onToast('Enter a role name.');
                  return;
                }
                onCreateRole({
                  id: `role-${Date.now()}`,
                  name: newRoleName.trim(),
                  description: newRoleDesc.trim() || 'Custom school operational role',
                  userCount: 0,
                  permissions: [
                    { key: 'marks.enter', label: 'Enter & Submit Subject Marks', enabled: Boolean(newRolePerms['marks.enter']), adminHolds: true },
                    { key: 'attendance.mark', label: 'Mark Daily / Period Attendance', enabled: Boolean(newRolePerms['attendance.mark']), adminHolds: true },
                    { key: 'students.edit', label: 'Edit Student Details & Guardians', enabled: Boolean(newRolePerms['students.edit']), adminHolds: true },
                    { key: 'notices.send', label: 'Send Class Notices', enabled: Boolean(newRolePerms['notices.send']), adminHolds: true },
                    { key: 'fees.verify', label: 'Verify Fee Payments', enabled: false, adminHolds: false, requiresOwnerApproval: true },
                  ],
                });
                setNewRoleName('');
                setNewRoleDesc('');
              }}
              className="px-4 py-2 rounded-full bg-[#0D0C22] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Custom Role
            </button>
          </section>

          {/* Role Change Requests Queue (§9) */}
          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-3">
            <div>
              <h3 className="text-[15px] font-semibold text-[#111827]">
                Role Change Requests ({roleRequests.filter((r) => r.status === 'Pending').length} Pending)
              </h3>
              <p className="text-[12px] text-[#6B7280] mt-0.5">
                Standard cover/coordinator roles can be approved with MFA; sensitive escalations (e.g. Administrator or broad export) must route to School Owner.
              </p>
            </div>
            <div className="space-y-2.5">
              {roleRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-3.5 rounded-[14px] border border-[#ECEEF2] flex flex-wrap items-center justify-between gap-3 text-[12.5px]"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#111827]">{req.userName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-[11px] font-medium">
                        {req.requestedRole}
                      </span>
                      {req.sensitive && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10.5px] font-semibold">
                          Sensitive (Owner Approval)
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-[#F4F5F8] text-[#4B5563] text-[10.5px] font-medium">
                        {req.status}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-[#6B7280] mt-0.5">
                      {req.reason} · Requested {req.age}
                    </p>
                  </div>
                  {req.status === 'Pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onResolveRoleRequest(req.id, 'Reject')}
                        className="px-3 py-1 rounded-full bg-[#FFF1F2] text-[#E11D48] text-[11.5px] font-medium cursor-pointer"
                      >
                        Reject
                      </button>
                      {req.sensitive ? (
                        <button
                          type="button"
                          onClick={() => onResolveRoleRequest(req.id, 'Send to Owner')}
                          className="px-3 py-1 rounded-full bg-[#FEF3C7] text-[#B45309] text-[11.5px] font-medium cursor-pointer"
                        >
                          Route to Owner
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onResolveRoleRequest(req.id, 'Approve')}
                          className="px-3 py-1 rounded-full bg-[#0D0C22] text-white text-[11.5px] font-medium cursor-pointer"
                        >
                          Approve (MFA)
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* 4. PARENT ACCOUNTS */}
      {subTab === 'parents' && (
        <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
          <h2 className="text-[16px] font-semibold text-[#111827]">Parent App Accounts</h2>
          <p className="text-[12px] text-[#6B7280] mt-0.5 mb-4">
            Monitor guardian sign-in setup, resend invitations, or block compromised numbers.
          </p>
          <div className="divide-y divide-[#F3F4F6]">
            {guardians.map((g) => (
              <div key={g.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[13.5px] font-semibold text-[#111827]">{g.name}</p>
                  <p className="text-[12px] text-[#6B7280] tabular-nums">
                    {g.phone} · Students: {g.childrenNames.join(', ')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F4F5F8] text-[11.5px] font-medium">
                    {g.appStatus}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateGuardianAppStatus(g.id, 'Invited')}
                    className="px-3 py-1 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-[11.5px] font-medium cursor-pointer"
                  >
                    Resend Invite
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateGuardianAppStatus(
                        g.id,
                        g.appStatus === 'Blocked' ? 'Not Set Up' : 'Blocked'
                      )
                    }
                    className="px-3 py-1 rounded-full bg-[#FFF1F2] text-[#E11D48] text-[11.5px] font-medium cursor-pointer"
                  >
                    {g.appStatus === 'Blocked' ? 'Unblock' : 'Block Number'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. ACCESS REVIEW */}
      {subTab === 'access-review' && (
        <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-3">
          <h2 className="text-[16px] font-semibold text-[#111827]">
            Periodic Access & Privilege Review
          </h2>
          <p className="text-[12px] text-[#6B7280]">
            Verify active accounts, MFA compliance, and temporary cover expirations.
          </p>
          {[
            {
              key: 'adminCount',
              label: 'Verified active Administrator count matches school governance policy',
            },
            {
              key: 'mfaEnforced',
              label: 'Confirmed MFA is active for Administrator, Heads of Dept, and Bursar',
            },
            {
              key: 'tempCover',
              label: 'Reviewed temporary cover staff end dates (Dec 20, 2026)',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="p-3.5 rounded-[14px] border border-[#ECEEF2] flex items-center justify-between gap-3 cursor-pointer"
            >
              <span className="text-[13px] font-medium text-[#111827]">{item.label}</span>
              <input
                type="checkbox"
                checked={Boolean(reviewChecked[item.key])}
                onChange={(e) =>
                  setReviewChecked((prev) => ({ ...prev, [item.key]: e.target.checked }))
                }
              />
            </label>
          ))}
          <button
            type="button"
            onClick={() => {
              const checkedCount = Object.values(reviewChecked).filter(Boolean).length;
              const summary = `Term 1 Periodic Access Review (${checkedCount}/3 governance items attested)`;
              setAccessReviewHistory((prev) => [
                {
                  id: `rev-${Date.now()}`,
                  date: `${todayLabel()} · Just now`,
                  reviewer: currentUserName ?? 'Administrator',
                  summary,
                },
                ...prev,
              ]);
              onLogAction('Users & Roles', 'Completed Access Review', summary);
              onToast('Access review sign-off saved & recorded in Audit Log');
            }}
            className="px-5 py-2 rounded-full bg-[#0D0C22] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            Record Access Review Sign-Off
          </button>

          <div className="pt-4 border-t border-[#F3F4F6] space-y-2">
            <h3 className="text-[14px] font-semibold text-[#111827]">
              Completed Access Review History ({accessReviewHistory.length})
            </h3>
            {accessReviewHistory.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-[12px] bg-[#F4F5F8] flex flex-wrap items-center justify-between gap-2 text-[12px]"
              >
                <div>
                  <p className="font-semibold text-[#111827]">{item.summary}</p>
                  <p className="text-[11px] text-[#6B7280]">Reviewed by {item.reviewer}</p>
                </div>
                <span className="text-[11.5px] font-medium text-[#059669] tabular-nums">
                  {item.date}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 6. AUDIT LOG */}
      {subTab === 'audit' && (
        <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#111827]">Full System Audit Log</h2>
              <p className="text-[12px] text-[#6B7280]">
                Immutable activity history across student, marks, role, and settings changes.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportAudit}
              className="px-3.5 py-2 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Audit CSV
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 mb-4 p-3 rounded-[14px] bg-[#F4F5F8]">
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Search action or detail..."
              className="px-3 py-1.5 rounded-[10px] bg-white text-[12.5px]"
            />
            <select
              value={auditModuleFilter}
              onChange={(e) => setAuditModuleFilter(e.target.value)}
              className="px-3 py-1.5 rounded-[10px] bg-white text-[12.5px]"
            >
              <option value="All">All Modules</option>
              <option value="Students">Students</option>
              <option value="Guardians">Guardians</option>
              <option value="Academics">Academics</option>
              <option value="Marks">Marks</option>
              <option value="Users & Roles">Users & Roles</option>
              <option value="Settings">Settings</option>
              <option value="Comms">Comms</option>
            </select>
            <select
              value={auditActionFilter}
              onChange={(e) => setAuditActionFilter(e.target.value)}
              className="px-3 py-1.5 rounded-[10px] bg-white text-[12.5px]"
            >
              <option value="All">All Actions</option>
              {uniqueAuditActions.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
            <select
              value={auditUserFilter}
              onChange={(e) => setAuditUserFilter(e.target.value)}
              className="px-3 py-1.5 rounded-[10px] bg-white text-[12.5px]"
            >
              <option value="All">All Users</option>
              {uniqueAuditUsers.map((usr) => (
                <option key={usr} value={usr}>
                  {usr}
                </option>
              ))}
            </select>
          </div>

          <div className="divide-y divide-[#F3F4F6] text-[12.5px]">
            {filteredLogs.map((log) => (
              <div key={log.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-[#F4F5F8] text-[#4B5563] text-[11px] font-medium">
                      {log.module}
                    </span>
                    <span className="font-semibold text-[#111827]">{log.action}</span>
                    {log.sensitive && (
                      <span className="px-2 py-0.5 rounded-full bg-[#EDE9FE] text-[#5B3DF5] text-[10.5px] font-semibold">
                        MFA Verified
                      </span>
                    )}
                  </div>
                  <p className="text-[#4B5563] mt-0.5">{log.detail}</p>
                </div>
                <div className="text-right text-[11.5px] text-[#6B7280] tabular-nums">
                  <p className="font-medium text-[#111827]">{log.user}</p>
                  <p>
                    {log.timestamp}
                    {log.device ? ` · ${log.device}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

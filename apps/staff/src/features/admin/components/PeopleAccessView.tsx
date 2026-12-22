/* eslint-disable @typescript-eslint/ban-ts-comment -- verbatim reference port, see below */
// @ts-nocheck - verbatim port of reference admin UI (was compiled without strict mode)
import { useState } from 'react';
import { KeyRound, Lock, LogOut, Plus, Shield, ShieldCheck, UserPlus } from 'lucide-react';
import type {
  AccessReviewItem,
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

interface PeopleAccessViewProps {
  initialSubTab?: string | undefined;
  staff: StaffMember[];
  users: UserAccount[];
  roles: RoleDefinition[];
  roleRequests: RoleChangeRequest[];
  activeSessions: ActiveUserSession[];
  accessReviews: AccessReviewItem[];
  classes: SchoolClass[];
  subjects: SubjectAssignment[];
  guardians: GuardianRecord[];
  currentUserName?: string | undefined;
  onInviteUser: (user: UserAccount) => void;
  onToggleUserStatus: (id: string) => void;
  onAssignUserRole: (userId: string, roleName: string, scope: string, coverDates?: string) => void;
  onResetUserMfa: (id: string) => void;
  onResetUserPassword?: ((id: string) => void) | undefined;
  onRevokeAllUserSessions: (userId: string, userName: string) => void;
  onResolveRoleRequest: (id: string, action: 'Approve' | 'Reject' | 'Send to Owner') => void;
  onCreateRole: (newRole: RoleDefinition) => void;
  onToggleRolePermission: (roleId: string, permKey: string) => void;
  onAssignTeacherSubject: (subjectId: string, teacherName: string) => void;
  onUpdateGuardianAppStatus: (id: string, status: GuardianRecord['appStatus']) => void;
  onSubmitAccessReview: (input: {
    usersReviewed: number;
    issuesFlagged: number;
    checklist: Record<string, unknown>;
    summary: string;
  }) => void;
  onLogAction: (module: AuditLogEntry['module'], action: string, detail: string) => void;
  onToast: (msg: string) => void;
}

type PeopleSubTab = 'staff' | 'users' | 'roles' | 'parents' | 'access-review';

export function PeopleAccessView({
  initialSubTab,
  staff,
  users,
  roles,
  roleRequests,
  activeSessions,
  accessReviews,
  classes,
  subjects,
  guardians,
  currentUserName,
  onInviteUser,
  onToggleUserStatus,
  onAssignUserRole,
  onResetUserMfa,
  onResetUserPassword,
  onRevokeAllUserSessions,
  onResolveRoleRequest,
  onCreateRole,
  onToggleRolePermission,
  onAssignTeacherSubject,
  onUpdateGuardianAppStatus,
  onSubmitAccessReview,
  onLogAction,
  onToast,
}: PeopleAccessViewProps) {
  const resolveTab = (s?: string): PeopleSubTab => {
    if (s === 'directory' || s === 'staff') return 'staff';
    if (s === 'roles' || s === 'role-requests') return 'roles';
    if (s === 'parents') return 'parents';
    if (s === 'access-review') return 'access-review';
    return 'users';
  };
  const [subTab, setSubTab] = useState<PeopleSubTab>(resolveTab(initialSubTab));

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

  // Custom role creator (strictly operational keys held by Administrator)
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [newRolePerms, setNewRolePerms] = useState<Record<string, boolean>>({
    'students.edit': true,
    'attendance.edit': true,
    'guardians.link': false,
    'notices.send': false,
  });

  // Access review checklist
  const [reviewChecked, setReviewChecked] = useState<Record<string, boolean>>({
    adminCount: true,
    mfaEnforced: true,
    tempCover: false,
  });

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-medium text-[#64748B]">
          Staff Onboarding, Invitations, Safe-Limit Roles, Parent Accounts &amp; Access Reviews
        </p>
        <h1 className="text-[26px] sm:text-[30px] font-semibold text-neutral-950 tracking-[-0.025em] leading-tight mt-0.5">
          Users &amp; Access Control
        </h1>
      </div>

      <div className="flex items-center gap-1.5 bg-white p-1.5 rounded-xl border border-[#E4E7EC] overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'users', label: 'Users & Invites' },
            { id: 'staff', label: 'Staff Directory (Non-HR)' },
            { id: 'roles', label: 'Roles & Safe Limits' },
            { id: 'parents', label: 'Parent Accounts' },
            { id: 'access-review', label: `Access Review (${accessReviews.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#111827]">
              System Users & Security
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-0.5 mb-4">
              Manage account status, MFA verification, password resets, and active sessions.
            </p>

            <div className="space-y-3">
              {users.map((u) => {
                const isOnlyAdmin =
                  u.role === 'Administrator' &&
                  users.filter((x) => x.role === 'Administrator' && x.status === 'Active').length <=
                    1;
                return (
                  <div
                    key={u.id}
                    className="p-4 rounded-[16px] border border-[#ECEEF2] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="w-full space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[14px] font-semibold text-[#111827]">
                              {u.name}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-xs font-medium">
                              {u.role}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-xs font-medium ${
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
                          <p className="text-[13px] text-[#6B7280] mt-0.5">
                            {u.email} · Scope: {u.scope} · Last sign-in: {u.lastSignIn}
                          </p>
                          <p className="text-xs mt-0.5">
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
                            className="px-2.5 py-1.5 rounded-full bg-[#F1EFFD] hover:bg-[#E4DFFE] text-xs font-medium text-[#5B3DF5] cursor-pointer"
                          >
                            {editingUserId === u.id ? 'Close' : 'Role / Scope'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (onResetUserPassword) {
                                onResetUserPassword(u.id);
                              } else {
                                onLogAction(
                                  'Users & Roles',
                                  'Password Reset Sent',
                                  `Sent reset link to ${u.email}`,
                                );
                                onToast(`Password reset sent to ${u.email}`);
                              }
                            }}
                            title="Send password reset"
                            className="px-2.5 py-1.5 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-xs font-medium text-[#374151] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <KeyRound className="w-3 h-3" />
                            Reset PW
                          </button>
                          <button
                            type="button"
                            onClick={() => onResetUserMfa(u.id)}
                            title="Reset MFA after identity check"
                            className="px-2.5 py-1.5 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-xs font-medium text-[#374151] cursor-pointer"
                          >
                            Reset MFA
                          </button>
                          <button
                            type="button"
                            onClick={() => onRevokeAllUserSessions(u.id, u.name)}
                            className="px-2.5 py-1.5 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-xs font-medium text-[#374151] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <LogOut className="w-3 h-3" />
                            Revoke
                          </button>
                          <button
                            type="button"
                            disabled={isOnlyAdmin}
                            onClick={() => onToggleUserStatus(u.id)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium ${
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
                            className="px-2.5 py-1.5 rounded-[8px] bg-white text-[13px]"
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
                            className="px-2.5 py-1.5 rounded-[8px] bg-white text-[13px]"
                          />
                          <input
                            type="text"
                            value={editUserCover}
                            onChange={(e) => setEditUserCover(e.target.value)}
                            placeholder="Cover dates (optional)"
                            className="px-2.5 py-1.5 rounded-[8px] bg-white text-[13px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (u.name === currentUserName && editUserRole !== u.role) {
                                onToast(
                                  'An administrator cannot approve or escalate their own role change.',
                                );
                                return;
                              }
                              onAssignUserRole(
                                u.id,
                                editUserRole,
                                editUserScope.trim() || u.scope,
                                editUserCover.trim() || undefined,
                              );
                              setEditingUserId(null);
                            }}
                            className="px-3 py-1.5 rounded-full bg-[#0D0C22] text-white text-[13px] font-medium cursor-pointer"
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
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#111827] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#6C47FF]" />
              Invite & Onboarding
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-0.5 mb-4">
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
                <label className="block text-xs font-medium text-[#4B5563] mb-1">Full Name</label>
                <input
                  type="text"
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  placeholder="e.g. Mr. Daniel Owusu"
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={invEmail}
                  onChange={(e) => setInvEmail(e.target.value)}
                  placeholder="name@school.edu"
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">Role</label>
                <select
                  value={invRole}
                  onChange={(e) => setInvRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-sm"
                >
                  <option value="Teacher">Teacher</option>
                  <option value="Head of Dept">Head of Dept</option>
                  <option value="Temporary Cover">Temporary Cover</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">
                  Class / Subject Scope
                </label>
                <input
                  type="text"
                  value={invScope}
                  onChange={(e) => setInvScope(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">
                  Temporary Cover Dates (Optional)
                </label>
                <input
                  type="text"
                  value={invCoverDates}
                  onChange={(e) => setInvCoverDates(e.target.value)}
                  placeholder="e.g. Jan 11 – Jan 25, 2027"
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-full bg-[#0D0C22] text-white text-sm font-medium cursor-pointer"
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
                <h2 className="text-[17px] sm:text-lg font-semibold text-[#111827]">
                  Staff Directory
                </h2>
                <p className="text-[13px] text-[#6B7280]">
                  Teaching and administrative roster with today&apos;s duty status.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {staff.map((stf) => (
                <div key={stf.id} className="p-4 rounded-[16px] border border-[#ECEEF2]">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-[14px] font-semibold text-[#111827]">{stf.name}</h3>
                      <p className="text-[13px] text-[#6B7280]">
                        {stf.title} · {stf.department}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        stf.status === 'On Duty'
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : 'bg-[#FFF1F2] text-[#E11D48]'
                      }`}
                    >
                      {stf.status}
                    </span>
                  </div>
                  <p className="text-[13px] text-[#4B5563] mt-3">{stf.email}</p>
                  <p className="text-xs text-[#6B7280] tabular-nums">{stf.phone}</p>
                  <p className="text-xs text-[#6C47FF] mt-2 font-medium">
                    Assigned: {stf.classes.join(', ')}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-base font-semibold text-[#111827]">
                  Teacher Class & Subject Assignments ({classes.length} Classes)
                </h3>
                <p className="text-[13px] text-[#6B7280]">
                  Reassign class subjects across teachers; changes sync immediately to Staff
                  Directory and Marks Monitor.
                </p>
              </div>
            </div>
            <div className="divide-y divide-[#F3F4F6] text-sm">
              {subjects.map((sub) => (
                <div
                  key={sub.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-[#111827]">
                      {sub.className} · {sub.name}{' '}
                      <span className="text-xs text-[#6B7280] font-normal">({sub.code})</span>
                    </p>
                    <p className="text-xs text-[#6B7280]">
                      {sub.type} · Weight {sub.weighting}%
                    </p>
                  </div>
                  <select
                    value={sub.teacher}
                    onChange={(e) => onAssignTeacherSubject(sub.id, e.target.value)}
                    className="px-3 py-1.5 rounded-full bg-[#F4F5F8] text-[13px] font-medium text-[#111827] cursor-pointer"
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
                    <h2 className="text-[17px] sm:text-lg font-semibold text-[#111827] flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[#6C47FF]" />
                      {role.name}
                    </h2>
                    <p className="text-[13px] text-[#6B7280] mt-0.5">{role.description}</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F4F5F8] text-xs font-medium tabular-nums">
                    {role.userCount} user(s)
                  </span>
                </div>

                <div className="space-y-2.5">
                  {role.permissions.map((perm) => {
                    const isProtectedRole =
                      Boolean(role.isSystemAdmin) ||
                      role.name.toLowerCase().includes('headteacher');
                    const lockedBySafeLimit =
                      !perm.adminHolds || perm.requiresOwnerApproval || isProtectedRole;
                    return (
                      <div
                        key={perm.key}
                        className="p-3 rounded-[12px] bg-[#F4F5F8] flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-medium text-[#111827]">{perm.label}</p>
                          {lockedBySafeLimit && (
                            <p className="text-xs text-[#D97706] flex items-center gap-1 mt-0.5">
                              <Lock className="w-3 h-3" />
                              {isProtectedRole
                                ? 'Protected Role (Owner Managed)'
                                : 'Requires Owner Approval (Safe Limit)'}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={lockedBySafeLimit}
                          onClick={() => onToggleRolePermission(role.id, perm.key)}
                          className={`px-3 py-1 rounded-full text-xs font-medium ${
                            lockedBySafeLimit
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
            <h3 className="text-base font-semibold text-[#111827]">
              Create Custom Role (Within Safe Limits)
            </h3>
            <p className="text-[13px] text-[#6B7280] mt-0.5 mb-3">
              Administrators can create custom roles using operational permissions they already
              hold. Finance verification and Owner-locked privileges remain excluded.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <input
                type="text"
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
                placeholder="Role name (e.g. Exam Coordinator)"
                className="px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-sm"
              />
              <input
                type="text"
                value={newRoleDesc}
                onChange={(e) => setNewRoleDesc(e.target.value)}
                placeholder="Role description & scope"
                className="px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
              {[
                { key: 'students.edit', label: 'Edit Student Records & Documents', safe: true },
                {
                  key: 'attendance.edit',
                  label: 'Manage Cover Registers & Attendance',
                  safe: true,
                },
                { key: 'guardians.link', label: 'Prepare Guardian Links', safe: true },
                { key: 'notices.send', label: 'Send Routine Notices & Templates', safe: true },
                {
                  key: 'marks.approve',
                  label: 'Approve Marks / Publish Reports (Headteacher)',
                  safe: false,
                },
                {
                  key: 'payments.verify',
                  label: 'Verify Fee Payments (Accountant / Owner)',
                  safe: false,
                },
                { key: 'terms.unlock', label: 'Unlock Closed Term (Owner Only)', safe: false },
              ].map((perm) => (
                <label
                  key={perm.key}
                  className={`p-3 rounded-[12px] flex items-center justify-between text-sm ${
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
                if (newRoleName.trim().toLowerCase() === 'headteacher') {
                  onToast('The Headteacher role can only be created or changed by the Owner.');
                  return;
                }
                onCreateRole({
                  id: `role-${Date.now()}`,
                  name: newRoleName.trim(),
                  description: newRoleDesc.trim() || 'Custom school operational role',
                  userCount: 0,
                  permissions: [
                    {
                      key: 'students.edit',
                      label: 'Edit Student Records & Documents',
                      enabled: Boolean(newRolePerms['students.edit']),
                      adminHolds: true,
                    },
                    {
                      key: 'attendance.edit',
                      label: 'Manage Cover Registers & Attendance',
                      enabled: Boolean(newRolePerms['attendance.edit']),
                      adminHolds: true,
                    },
                    {
                      key: 'guardians.link',
                      label: 'Prepare Guardian Links',
                      enabled: Boolean(newRolePerms['guardians.link']),
                      adminHolds: true,
                    },
                    {
                      key: 'notices.send',
                      label: 'Send Routine Notices & Templates',
                      enabled: Boolean(newRolePerms['notices.send']),
                      adminHolds: true,
                    },
                  ],
                });
                setNewRoleName('');
                setNewRoleDesc('');
              }}
              className="px-4 py-2 rounded-full bg-[#0D0C22] text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Custom Role
            </button>
          </section>

          {/* Role Change Requests Queue (§9) */}
          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-3">
            <div>
              <h3 className="text-base font-semibold text-[#111827]">
                Role Change Requests ({roleRequests.filter((r) => r.status === 'Pending').length}{' '}
                Pending)
              </h3>
              <p className="text-[13px] text-[#6B7280] mt-0.5">
                Standard cover/coordinator roles can be approved with MFA; sensitive escalations
                (e.g. Administrator or broad export) must route to School Owner.
              </p>
            </div>
            <div className="space-y-2.5">
              {roleRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-3.5 rounded-[14px] border border-[#ECEEF2] flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#111827]">{req.userName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-xs font-medium">
                        {req.requestedRole}
                      </span>
                      {req.sensitive && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-xs font-semibold">
                          Sensitive (Owner Approval)
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-[#F4F5F8] text-[#4B5563] text-xs font-medium">
                        {req.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      {req.reason} · Requested {req.age}
                    </p>
                  </div>
                  {req.status === 'Pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onResolveRoleRequest(req.id, 'Reject')}
                        className="px-3 py-1 rounded-full bg-[#FFF1F2] text-[#E11D48] text-xs font-medium cursor-pointer"
                      >
                        Reject
                      </button>
                      {req.sensitive ? (
                        <button
                          type="button"
                          onClick={() => onResolveRoleRequest(req.id, 'Send to Owner')}
                          className="px-3 py-1 rounded-full bg-[#FEF3C7] text-[#B45309] text-xs font-medium cursor-pointer"
                        >
                          Route to Owner
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onResolveRoleRequest(req.id, 'Approve')}
                          className="px-3 py-1 rounded-full bg-[#0D0C22] text-white text-xs font-medium cursor-pointer"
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
          <h2 className="text-[17px] sm:text-lg font-semibold text-[#111827]">
            Parent App Accounts
          </h2>
          <p className="text-[13px] text-[#6B7280] mt-0.5 mb-4">
            Monitor guardian sign-in setup, resend invitations, or block compromised numbers.
          </p>
          <div className="divide-y divide-[#F3F4F6]">
            {guardians.map((g) => (
              <div key={g.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[14.5px] font-semibold text-[#111827]">{g.name}</p>
                  <p className="text-[13px] text-[#6B7280] tabular-nums">
                    {g.phone} · Students: {g.childrenNames.join(', ')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F4F5F8] text-xs font-medium">
                    {g.appStatus}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateGuardianAppStatus(g.id, 'Invited')}
                    className="px-3 py-1 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-xs font-medium cursor-pointer"
                  >
                    Resend Invite
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateGuardianAppStatus(
                        g.id,
                        g.appStatus === 'Blocked' ? 'Not Set Up' : 'Blocked',
                      )
                    }
                    className="px-3 py-1 rounded-full bg-[#FFF1F2] text-[#E11D48] text-xs font-medium cursor-pointer"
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
          <h2 className="text-[17px] sm:text-lg font-semibold text-[#111827]">
            Periodic Access & Privilege Review
          </h2>
          <p className="text-[13px] text-[#6B7280]">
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
              label: 'Reviewed temporary cover staff end dates',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="p-3.5 rounded-[14px] border border-[#ECEEF2] flex items-center justify-between gap-3 cursor-pointer"
            >
              <span className="text-sm font-medium text-[#111827]">{item.label}</span>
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
              const issuesFlagged = users.filter(
                (u) => u.status === 'Active' && !u.mfaEnabled,
              ).length;
              const summary = `Periodic Access Review (${checkedCount}/3 governance items attested, ${users.length} users reviewed)`;
              onSubmitAccessReview({
                usersReviewed: users.length,
                issuesFlagged,
                checklist: reviewChecked,
                summary,
              });
            }}
            className="px-5 py-2 rounded-full bg-[#0D0C22] text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            Save Access Review Sign-Off
          </button>

          <div className="pt-4 border-t border-[#F3F4F6] space-y-2">
            <h3 className="text-[14px] font-semibold text-[#111827]">
              Persisted Access Review History ({accessReviews.length})
            </h3>
            {accessReviews.length === 0 ? (
              <p className="text-sm text-[#6B7280]">No completed access reviews recorded yet.</p>
            ) : (
              accessReviews.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-[12px] bg-[#F4F5F8] flex flex-wrap items-center justify-between gap-2 text-[13px]"
                >
                  <div>
                    <p className="font-semibold text-[#111827]">{item.summary}</p>
                    <p className="text-xs text-[#6B7280]">
                      Reviewed by {item.reviewerName} · {item.usersReviewed} users ·{' '}
                      {item.issuesFlagged} MFA issues flagged
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[#059669] tabular-nums">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}

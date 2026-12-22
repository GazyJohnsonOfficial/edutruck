import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Smartphone,
  LogOut,
  CheckCircle2,
  UserCheck,
  LifeBuoy,
  KeyRound,
  Briefcase,
} from 'lucide-react';
import {
  getSupabase,
  teacherRequestLeave,
  teacherUpdateNotificationPrefs,
} from '@edutrack/api-client';
import type { TeacherProfile } from '../types/teacher';
import { InlineAlertBanner } from './StateFeedback';
import { formatAppError } from '../utils/portalLogic';

interface SelfServicePayload {
  profile?: {
    userId: string;
    fullName: string;
    email: string;
    employeeNo: string | null;
    department: string | null;
    jobTitle: string | null;
    hiredOn: string | null;
    contractEnd: string | null;
    status: string | null;
    mfaEnabled: boolean;
  };
  leaveRequests?: Array<{
    id: string;
    startsOn: string;
    endsOn: string;
    reason: string;
    status: string;
    decisionNote: string | null;
    createdAt: string;
    decidedAt: string | null;
  }>;
  payslips?: Array<{
    id: string;
    periodLabel: string;
    netDisplay: string;
    issuedAt: string;
  }>;
  notificationPrefs?: Record<string, boolean>;
}

interface AccountViewProps {
  schoolId: string;
  teacher: TeacherProfile;
  selfService: SelfServicePayload | null;
  isClassTeacherRoleActive: boolean;
  hasClassTeacherRole: boolean;
  onToggleRoleMode: () => void;
  onMutated: () => Promise<unknown> | void;
  onLogout?: () => void;
  onNotify: (msg: string) => void;
}

const DEFAULT_PREFS: Record<string, boolean> = {
  marksReturned: true,
  marksDeadlines: true,
  parentMessages: true,
  attendanceReminders: true,
  schoolNotices: true,
};

export const AccountView: React.FC<AccountViewProps> = ({
  schoolId,
  teacher,
  selfService,
  isClassTeacherRoleActive,
  hasClassTeacherRole,
  onToggleRoleMode,
  onMutated,
  onLogout,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<
    'profile' | 'security' | 'notifications' | 'leave' | 'help'
  >('profile');
  const [leaveFrom, setLeaveFrom] = useState('');
  const [leaveTo, setLeaveTo] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [prefs, setPrefs] = useState<Record<string, boolean>>({
    ...DEFAULT_PREFS,
    ...(selfService?.notificationPrefs ?? {}),
  });

  // Real Supabase Auth MFA state
  const [mfaFactors, setMfaFactors] = useState<
    Array<{ id: string; friendlyName: string; status: string }>
  >([]);
  const [enrollingQr, setEnrollingQr] = useState<{
    factorId: string;
    qrSvg: string;
    secret: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState('');

  useEffect(() => {
    setPrefs({
      ...DEFAULT_PREFS,
      ...(selfService?.notificationPrefs ?? {}),
    });
  }, [selfService?.notificationPrefs]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const supabase = getSupabase();
        const { data } = await supabase.auth.mfa.listFactors();
        if (!active || !data) return;
        const totp = (data.totp ?? []).map((f) => ({
          id: f.id,
          friendlyName: f.friendly_name ?? 'Authenticator App',
          status: f.status,
        }));
        setMfaFactors(totp);
      } catch {
        // Ignore if auth client is offline
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const initials = teacher.name
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleTogglePref = async (key: string) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    setErrorMsg(null);
    try {
      await teacherUpdateNotificationPrefs(schoolId, next);
      await onMutated();
      onNotify('Notification preferences saved.');
    } catch (err) {
      setPrefs(prefs);
      setErrorMsg(formatAppError(err, 'Could not update notification preferences.'));
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabase();
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword('');
      setConfirmPassword('');
      onNotify('Password updated securely.');
    } catch (err) {
      setErrorMsg(formatAppError(err, 'Could not update password.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSignOutOthers = async () => {
    setErrorMsg(null);
    try {
      const supabase = getSupabase();
      const { error } = await supabase.auth.signOut({ scope: 'others' });
      if (error) throw error;
      onNotify('Signed out of all other sessions.');
    } catch (err) {
      setErrorMsg(formatAppError(err, 'Could not revoke other sessions.'));
    }
  };

  const handleEnrollMfa = async () => {
    setErrorMsg(null);
    setSaving(true);
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'EduTrack Authenticator',
      });
      if (error) throw error;
      setEnrollingQr({
        factorId: data.id,
        qrSvg: data.totp.qr_code,
        secret: data.totp.secret,
      });
    } catch (err) {
      setErrorMsg(formatAppError(err, 'Could not start authenticator enrollment.'));
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollingQr || !totpCode.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabase();
      const { data: challengeData, error: cErr } = await supabase.auth.mfa.challenge({
        factorId: enrollingQr.factorId,
      });
      if (cErr) throw cErr;
      const { error: vErr } = await supabase.auth.mfa.verify({
        factorId: enrollingQr.factorId,
        challengeId: challengeData.id,
        code: totpCode.trim(),
      });
      if (vErr) throw vErr;
      const { data: listData } = await supabase.auth.mfa.listFactors();
      setMfaFactors(
        (listData?.totp ?? []).map((f) => ({
          id: f.id,
          friendlyName: f.friendly_name ?? 'Authenticator App',
          status: f.status,
        })),
      );
      setEnrollingQr(null);
      setTotpCode('');
      await onMutated();
      onNotify('Two-factor authentication enabled.');
    } catch (err) {
      setErrorMsg(formatAppError(err, 'Invalid authenticator code. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDisableMfa = async (factorId: string) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabase();
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) throw error;
      setMfaFactors((prev) => prev.filter((f) => f.id !== factorId));
      await onMutated();
      onNotify('Authenticator factor removed.');
    } catch (err) {
      setErrorMsg(formatAppError(err, 'Could not disable MFA factor.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveFrom || !leaveTo || !leaveReason.trim() || saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await teacherRequestLeave({
        schoolId,
        startsOn: leaveFrom,
        endsOn: leaveTo,
        reason: leaveReason.trim(),
      });
      setLeaveFrom('');
      setLeaveTo('');
      setLeaveReason('');
      await onMutated();
      onNotify('Leave request submitted for approval.');
    } catch (err) {
      setErrorMsg(formatAppError(err, 'Could not submit leave request.'));
    } finally {
      setSaving(false);
    }
  };

  const staffProfile = selfService?.profile;
  const leaveRequests = selfService?.leaveRequests ?? [];
  const payslips = selfService?.payslips ?? [];
  const hasVerifiedMfa = mfaFactors.some((f) => f.status === 'verified') || teacher.mfaEnabled;

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-neutral-950 text-white flex items-center justify-center text-[20px] font-semibold">
            {initials || 'TR'}
          </div>
          <div>
            <h1 className="text-[22px] font-semibold text-neutral-950 tracking-[-0.02em]">
              {teacher.title}
            </h1>
            <p className="text-[12.5px] text-neutral-500 mt-0.5">
              {[
                staffProfile?.employeeNo || teacher.staffId,
                staffProfile?.department || teacher.department,
                teacher.schoolName,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-[12.5px] font-medium">
          {[
            { id: 'profile', label: 'Profile' },
            { id: 'security', label: 'Security & MFA' },
            { id: 'notifications', label: 'Notifications' },
            { id: 'leave', label: 'Leave & HR' },
            { id: 'help', label: 'Help' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`px-4 py-2 rounded-full transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-black text-white font-semibold'
                  : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <InlineAlertBanner tone="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      )}

      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4 text-[13px]">
            <h2 className="text-[16px] font-semibold text-neutral-950 border-b border-neutral-100 pb-3">
              Staff Identity & Contact
            </h2>
            <div className="space-y-3">
              <div>
                <span className="text-[12px] text-neutral-400">Full Legal Name</span>
                <p className="font-semibold text-neutral-950">
                  {staffProfile?.fullName || teacher.name}
                </p>
              </div>
              <div>
                <span className="text-[12px] text-neutral-400">Official School Email</span>
                <p className="font-medium text-neutral-800">
                  {staffProfile?.email || teacher.email || 'Not set'}
                </p>
              </div>
              <div>
                <span className="text-[12px] text-neutral-400">Department & Role</span>
                <p className="font-medium text-neutral-800">
                  {[staffProfile?.jobTitle, staffProfile?.department].filter(Boolean).join(' · ') ||
                    'Academic Staff'}
                </p>
              </div>
              <div>
                <span className="text-[12px] text-neutral-400">Active Role Scope</span>
                <div className="flex items-center justify-between mt-1 p-3.5 rounded-[16px] bg-[#f5f6f7]">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-neutral-800" />
                    <span className="font-semibold text-neutral-950">
                      {isClassTeacherRoleActive
                        ? 'Form Teacher + Subject Teacher'
                        : 'Subject Teacher'}
                    </span>
                  </div>
                  {hasClassTeacherRole && (
                    <button
                      type="button"
                      onClick={onToggleRoleMode}
                      className="px-3 py-1 rounded-full bg-black text-white text-[11.5px] font-medium cursor-pointer"
                    >
                      Switch Scope
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4 text-[13px]">
            <h2 className="text-[16px] font-semibold text-neutral-950 border-b border-neutral-100 pb-3">
              Employment Record
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-[16px] bg-[#f5f6f7]">
                <span className="text-[11.5px] text-neutral-500">Staff Number</span>
                <p className="font-semibold text-neutral-950 mt-0.5">
                  {staffProfile?.employeeNo || 'Pending HR assignment'}
                </p>
              </div>
              <div className="p-3.5 rounded-[16px] bg-[#f5f6f7]">
                <span className="text-[11.5px] text-neutral-500">Employment Status</span>
                <p className="font-semibold text-neutral-950 mt-0.5 capitalize">
                  {staffProfile?.status || 'Active'}
                </p>
              </div>
              <div className="p-3.5 rounded-[16px] bg-[#f5f6f7]">
                <span className="text-[11.5px] text-neutral-500">Hire Date</span>
                <p className="font-medium text-neutral-900 mt-0.5">
                  {staffProfile?.hiredOn || 'Not recorded'}
                </p>
              </div>
              <div className="p-3.5 rounded-[16px] bg-[#f5f6f7]">
                <span className="text-[11.5px] text-neutral-500">School</span>
                <p className="font-medium text-neutral-900 mt-0.5">{teacher.schoolName}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4 text-[13px]">
            <h2 className="text-[16px] font-semibold text-neutral-950">
              Multi-Factor Authentication & Sessions
            </h2>

            <div
              className={`p-4 rounded-[18px] flex items-start justify-between gap-3 ${
                hasVerifiedMfa ? 'bg-emerald-50 text-emerald-950' : 'bg-amber-50 text-amber-950'
              }`}
            >
              <div className="flex items-start gap-3">
                <Smartphone
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    hasVerifiedMfa ? 'text-[#22a028]' : 'text-amber-600'
                  }`}
                />
                <div>
                  <div className="font-semibold">
                    {hasVerifiedMfa ? 'MFA Enabled (Authenticator App)' : 'MFA Not Enrolled Yet'}
                  </div>
                  <p className="text-[12px] opacity-85 mt-0.5">
                    {hasVerifiedMfa
                      ? 'Your account is protected with a verified TOTP authenticator.'
                      : 'Protect your staff sign-in with an authenticator app.'}
                  </p>
                </div>
              </div>
              {!hasVerifiedMfa && !enrollingQr && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleEnrollMfa}
                  className="px-3.5 py-1.5 rounded-full bg-black text-white text-[12px] font-medium shrink-0 cursor-pointer"
                >
                  Enable MFA
                </button>
              )}
            </div>

            {enrollingQr && (
              <form
                onSubmit={handleVerifyMfa}
                className="p-4 rounded-[18px] bg-[#f5f6f7] space-y-3"
              >
                <div className="font-semibold text-neutral-950">Set Up Authenticator App</div>
                {enrollingQr.qrSvg.startsWith('data:image/') ||
                enrollingQr.qrSvg.startsWith('http') ? (
                  <img
                    src={enrollingQr.qrSvg}
                    alt="TOTP QR code"
                    className="w-40 h-40 bg-white p-2 rounded-xl border border-neutral-200"
                  />
                ) : (
                  <div className="p-3 rounded-xl bg-white border border-neutral-200 text-[11.5px] text-neutral-600 space-y-1">
                    <div className="font-medium text-neutral-900">
                      Add this setup key to your authenticator app (Google Authenticator / Authy):
                    </div>
                    <div className="font-mono text-[11px] text-neutral-500 break-all">
                      {enrollingQr.qrSvg}
                    </div>
                  </div>
                )}
                <div className="text-[11.5px] text-neutral-600 break-all">
                  Manual secret:{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white border border-neutral-200 font-semibold text-neutral-900">
                    {enrollingQr.secret}
                  </code>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="6-digit code"
                    className="flex-1 px-3.5 py-2 rounded-xl bg-white border border-neutral-200 outline-hidden"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-full bg-black text-white text-[12px] font-medium cursor-pointer"
                  >
                    Verify
                  </button>
                </div>
              </form>
            )}

            {mfaFactors.length > 0 && (
              <div className="space-y-2">
                {mfaFactors.map((f) => (
                  <div
                    key={f.id}
                    className="p-3 bg-[#f5f6f7] rounded-[14px] flex items-center justify-between"
                  >
                    <div>
                      <div className="font-medium text-neutral-950">{f.friendlyName}</div>
                      <div className="text-[11px] text-neutral-500 capitalize">{f.status}</div>
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleDisableMfa(f.id)}
                      className="text-[11.5px] text-rose-600 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-neutral-100 flex items-center justify-between">
              <div>
                <div className="font-semibold text-neutral-950">Current Browser Session</div>
                <div className="text-[11.5px] text-neutral-500">Signed in as {teacher.email}</div>
              </div>
              <button
                type="button"
                onClick={handleSignOutOthers}
                className="text-[12px] font-medium text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out other devices</span>
              </button>
            </div>
          </div>

          <form
            onSubmit={handleChangePassword}
            className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4 text-[13px]"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-neutral-900" />
              <h2 className="text-[16px] font-semibold text-neutral-950">Change Password</h2>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block font-medium text-neutral-700 mb-1">New Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#f5f6f7] border border-neutral-200 outline-hidden"
                />
              </div>
              <div>
                <label className="block font-medium text-neutral-700 mb-1">Confirm Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat new password"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#f5f6f7] border border-neutral-200 outline-hidden"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-40 text-white text-[12.5px] font-medium cursor-pointer"
              >
                {saving ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === 'notifications' && (
        <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4 text-[13px] max-w-2xl">
          <h2 className="text-[16px] font-semibold text-neutral-950 border-b border-neutral-100 pb-3">
            Alert & Digest Preferences
          </h2>
          {[
            {
              key: 'marksReturned',
              label: 'Marks Sheet Returns & Approval Updates',
              desc: 'Immediate alert when an admin or class teacher returns or approves marks.',
            },
            {
              key: 'marksDeadlines',
              label: 'Assessment Entry Deadlines',
              desc: 'Reminders before assessment due dates and term closing locks.',
            },
            {
              key: 'parentMessages',
              label: 'Verified Guardian & Staff Messages',
              desc: 'Alert when a parent or colleague replies to a logged thread.',
            },
            {
              key: 'attendanceReminders',
              label: 'Daily Register Reminders',
              desc: 'Prompt when morning class attendance has not yet been recorded.',
            },
            {
              key: 'schoolNotices',
              label: 'Official School Notices & Events',
              desc: 'Updates posted by the school administration or director.',
            },
          ].map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-4 p-3.5 rounded-[16px] bg-[#f5f6f7]"
            >
              <div>
                <div className="font-semibold text-neutral-950">{item.label}</div>
                <div className="text-[12px] text-neutral-500">{item.desc}</div>
              </div>
              <button
                type="button"
                onClick={() => handleTogglePref(item.key)}
                className={`px-3.5 py-1.5 rounded-full text-[11.5px] font-semibold shrink-0 cursor-pointer transition-colors ${
                  prefs[item.key] ? 'bg-[#22a028] text-white' : 'bg-white text-neutral-500'
                }`}
              >
                {prefs[item.key] ? 'Enabled' : 'Muted'}
              </button>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'leave' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSubmitLeave}
            className="lg:col-span-5 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4 text-[13px] h-fit"
          >
            <div className="flex items-center gap-2 border-b border-neutral-100 pb-3">
              <Briefcase className="w-4 h-4 text-neutral-900" />
              <h2 className="text-[16px] font-semibold text-neutral-950">Request Leave</h2>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-neutral-700 mb-1">Start Date *</label>
                <input
                  type="date"
                  required
                  value={leaveFrom}
                  onChange={(e) => setLeaveFrom(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#f5f6f7] border border-neutral-200 outline-hidden"
                />
              </div>
              <div>
                <label className="block font-medium text-neutral-700 mb-1">End Date *</label>
                <input
                  type="date"
                  required
                  value={leaveTo}
                  onChange={(e) => setLeaveTo(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#f5f6f7] border border-neutral-200 outline-hidden"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-neutral-700 mb-1">Reason *</label>
              <textarea
                rows={3}
                required
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Explain dates and handover coverage if applicable..."
                className="w-full p-3 rounded-xl bg-[#f5f6f7] border border-neutral-200 outline-hidden"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 bg-black hover:bg-neutral-800 disabled:opacity-40 text-white rounded-full font-medium cursor-pointer"
            >
              {saving ? 'Submitting...' : 'Submit Leave Request'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
              <h2 className="text-[16px] font-semibold text-neutral-950">My Leave History</h2>
              {leaveRequests.length === 0 ? (
                <p className="text-[13px] text-neutral-400 py-6 text-center">
                  No leave requests submitted yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {leaveRequests.map((lr) => (
                    <div
                      key={lr.id}
                      className="p-3.5 rounded-[16px] bg-[#f5f6f7] flex items-center justify-between gap-3 text-[13px]"
                    >
                      <div>
                        <div className="font-semibold text-neutral-950">
                          {lr.startsOn} → {lr.endsOn}
                        </div>
                        <div className="text-[12px] text-neutral-600 mt-0.5">{lr.reason}</div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize shrink-0 ${
                          lr.status === 'approved'
                            ? 'bg-[#22a028] text-white'
                            : lr.status === 'rejected'
                              ? 'bg-rose-600 text-white'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {lr.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
              <h2 className="text-[16px] font-semibold text-neutral-950">Payslips</h2>
              {payslips.length === 0 ? (
                <p className="text-[13px] text-neutral-400 py-6 text-center">
                  No payroll statements issued yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {payslips.map((ps) => (
                    <div
                      key={ps.id}
                      className="p-3.5 rounded-[16px] bg-[#f5f6f7] flex items-center justify-between text-[13px]"
                    >
                      <span className="font-semibold text-neutral-950">{ps.periodLabel}</span>
                      <span className="text-neutral-700 font-medium">{ps.netDisplay}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'help' && (
        <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4 text-[13px]">
          <div className="flex items-center gap-2 border-b border-neutral-100 pb-3">
            <LifeBuoy className="w-4 h-4 text-neutral-900" />
            <h2 className="text-[16px] font-semibold text-neutral-950">
              Teacher Portal Guide & Policies
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-[18px] bg-[#f5f6f7] space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-neutral-950">
                <CheckCircle2 className="w-4 h-4 text-[#22a028]" />
                <span>Marks Workflow & Truncation</span>
              </div>
              <p className="text-neutral-600 text-[12.5px]">
                All marks can be saved as Draft locally and online before submitting. Approved term
                scores are truncated to 2 decimal places and locked against direct edits; use
                Request Correction after approval.
              </p>
            </div>
            <div className="p-4 rounded-[18px] bg-[#f5f6f7] space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-neutral-950">
                <ShieldCheck className="w-4 h-4 text-[#22a028]" />
                <span>Privacy & Role Scope</span>
              </div>
              <p className="text-neutral-600 text-[12.5px]">
                Only classes and subjects assigned to your membership are visible. Guardian phone
                numbers are restricted to verified primary guardians for Form Teachers.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

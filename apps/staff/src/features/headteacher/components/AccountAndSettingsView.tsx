import React, { useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  CheckCircle2,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import type { HeadteacherWorkspaceFeed } from '@edutrack/api-client';
import {
  getSupabase,
  headteacherRequestOwnLeave,
  headteacherUpdateAcademicPolicy,
  headteacherUpdateNotificationPrefs,
} from '@edutrack/api-client';

const DEFAULT_PREFS = {
  marksSubmitted: true,
  escalationsAlert: true,
  attendanceAlerts: true,
  leaveRequests: true,
  termClosingReminders: true,
};

export const AccountAndSettingsView: React.FC<{
  feed: HeadteacherWorkspaceFeed;
  initialSubTab?: 'profile' | 'security' | 'notifications' | 'leave' | 'policy';
  onRefresh: () => Promise<void>;
  onLogout: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, initialSubTab = 'profile', onRefresh, onLogout, onToast }) => {
  const [subTab, setSubTab] = useState<
    'profile' | 'security' | 'notifications' | 'leave' | 'policy'
  >(initialSubTab);

  // MFA state
  const [factors, setFactors] = useState<
    Array<{ id: string; friendlyName: string; status: string }>
  >([]);
  const [enrollData, setEnrollData] = useState<{
    factorId: string;
    qrSvg: string;
    secret: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);

  // Password state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Preferences state
  const [prefs, setPrefs] = useState<Record<string, boolean>>({
    ...DEFAULT_PREFS,
    ...(feed.profile.notificationPrefs ?? {}),
  });

  // Own leave request state
  const [leaveFrom, setLeaveFrom] = useState('');
  const [leaveTo, setLeaveTo] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  // Academic & display policy state
  const [feeHold, setFeeHold] = useState(feed.school.academicPolicy.feeHoldForReportCards);
  const [showPositions, setShowPositions] = useState(
    feed.school.academicPolicy.showPositionToParents,
  );
  const [passMark, setPassMark] = useState(feed.school.academicPolicy.promotionPassMark);
  const [nextTermDate, setNextTermDate] = useState(feed.school.nextTermBeginsOn ?? '');
  const [coverNote, setCoverNote] = useState(feed.school.academicPolicy.reportCardCoverNote ?? '');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    let active = true;
    void getSupabase()
      .auth.mfa.listFactors()
      .then(({ data }) => {
        if (!active || !data) return;
        setFactors(
          (data.totp ?? []).map((f) => ({
            id: f.id,
            friendlyName: f.friendly_name ?? 'Authenticator App',
            status: f.status,
          })),
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleStartMfa = async () => {
    setMfaBusy(true);
    try {
      const { data, error } = await getSupabase().auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Headteacher Authenticator',
      });
      if (error || !data) throw error ?? new Error('Unable to start MFA enrollment');
      setEnrollData({ factorId: data.id, qrSvg: data.totp.qr_code, secret: data.totp.secret });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to enroll MFA', 'error');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = totpCode.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      onToast('Enter a valid 6-digit code.', 'error');
      return;
    }
    setMfaBusy(true);
    try {
      const supabase = getSupabase();
      const factorId = enrollData?.factorId ?? factors[0]?.id;
      if (!factorId) throw new Error('No authenticator factor found.');
      const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId });
      if (chErr || !ch) throw chErr ?? new Error('Challenge failed');
      const { error: vErr } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: ch.id,
        code: cleaned,
      });
      if (vErr) throw vErr;
      const { data: listed } = await supabase.auth.mfa.listFactors();
      setFactors(
        (listed?.totp ?? []).map((f) => ({
          id: f.id,
          friendlyName: f.friendly_name ?? 'Authenticator App',
          status: f.status,
        })),
      );
      setEnrollData(null);
      setTotpCode('');
      await onRefresh();
      onToast('MFA verified & session elevated to aal2.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'MFA verification failed.', 'error');
    } finally {
      setMfaBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] sm:text-[30px] font-semibold text-zinc-950 tracking-[-0.025em]">
          Profile, Security &amp; Academic Preferences
        </h1>
        <p className="text-sm text-slate-600">
          Manage your Headteacher profile, mandatory two-factor authentication, alert preferences,
          leave requests &amp; academic policy defaults
        </p>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap text-xs font-medium">
        {[
          { id: 'profile', label: 'My Profile' },
          { id: 'security', label: 'MFA & Password Security' },
          { id: 'policy', label: 'Academic & Display Policy' },
          { id: 'notifications', label: 'Notification Preferences' },
          { id: 'leave', label: `My Leave (${feed.ownLeaveRequests.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`px-4 py-2 rounded-full cursor-pointer transition-colors ${
              subTab === t.id
                ? 'bg-[#18181B] hover:bg-zinc-800 text-white font-semibold shadow-xs'
                : 'bg-white text-slate-700 hover:text-black border border-zinc-200/80'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-6 bg-white rounded-[24px] p-6 border border-zinc-200/80 shadow-xs space-y-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#18181B] text-white font-bold text-lg flex items-center justify-center shrink-0">
                <User className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-zinc-950">{feed.profile.fullName}</h2>
                <p className="text-xs text-slate-500">{feed.profile.email}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F4F5F7] text-zinc-800 text-[11px] font-semibold">
                    Headteacher · {feed.school.name}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                    Auth Level: {feed.profile.aal.toUpperCase()}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2">
              <div className="p-3.5 rounded-2xl bg-[#F4F5F7]">
                <div className="text-slate-500">Active Academic Year</div>
                <div className="font-semibold text-zinc-950 mt-0.5">
                  {feed.school.academicYear || 'Not configured'}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#F4F5F7]">
                <div className="text-slate-500">Active Term</div>
                <div className="font-semibold text-zinc-950 mt-0.5">
                  {feed.school.currentTerm || 'Not configured'}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#F4F5F7]">
                <div className="text-slate-500">MFA Enrollment</div>
                <div className="font-semibold text-zinc-950 mt-0.5">
                  {factors.length > 0 ? 'Authenticator Active' : 'Pending Setup'}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#F4F5F7]">
                <div className="text-slate-500">Phone on File</div>
                <div className="font-semibold text-zinc-950 mt-0.5">
                  {feed.profile.phone || 'Not set'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out Securely
            </button>
          </section>

          <section className="lg:col-span-6 bg-white rounded-[24px] p-6 border border-zinc-200/80 shadow-xs space-y-3 text-xs">
            <h3 className="text-base font-semibold text-zinc-950 inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-zinc-800" />
              Role Scope &amp; Governance Separation
            </h3>
            <p className="text-slate-600 leading-relaxed">
              Your account operates across the entire school ({feed.school.name}) with academic
              decision authority, mark approvals, report card publishing, student status outcomes,
              discipline oversight, and teaching supervision.
            </p>
            <div className="p-3.5 rounded-2xl bg-[#F4F5F7] space-y-1 text-slate-700">
              <div className="font-semibold text-zinc-950">Operational Separation</div>
              <div>
                Student/guardian maintenance, user management, and operational settings belong to
                the School Administrator. Fee receipts/payroll/unlocking belong to Finance/HR/Owner.
              </div>
            </div>
          </section>
        </div>
      )}

      {subTab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-6 bg-white rounded-[24px] p-6 border border-zinc-200/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-950 inline-flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-zinc-800" />
                Two-Factor Authentication (TOTP)
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                  factors.length > 0 ? 'bg-[#F4F5F7] text-zinc-800' : 'bg-amber-50 text-amber-800'
                }`}
              >
                {factors.length > 0 ? 'Enrolled' : 'Not Enrolled'}
              </span>
            </div>

            {factors.length === 0 && !enrollData && (
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 space-y-3">
                <p>
                  Sensitive Headteacher decisions (approving marks, processing results,
                  publishing/withdrawing report cards, status decisions, grading changes, emergency
                  alerts, locking terms) require an enrolled authenticator app.
                </p>
                <button
                  type="button"
                  disabled={mfaBusy}
                  onClick={() => void handleStartMfa()}
                  className="px-4 py-2 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white font-semibold cursor-pointer"
                >
                  Enroll Authenticator App
                </button>
              </div>
            )}

            {enrollData && (
              <form
                onSubmit={(e) => void handleVerifyMfa(e)}
                className="p-4 rounded-2xl bg-[#F4F5F7] space-y-3 text-xs"
              >
                <div className="font-semibold text-zinc-950">Authenticator Setup</div>
                {enrollData.qrSvg.startsWith('data:image/') ||
                enrollData.qrSvg.startsWith('http') ? (
                  <img
                    src={enrollData.qrSvg}
                    alt="TOTP QR code"
                    className="w-36 h-36 bg-white p-2 rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="p-3 rounded-xl bg-white border border-slate-200 font-mono text-[11px] break-all text-slate-600">
                    {enrollData.qrSvg}
                  </div>
                )}
                <div className="text-slate-700">
                  Secret Key:{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-semibold">
                    {enrollData.secret}
                  </code>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="6-digit code"
                    className="flex-1 px-3.5 py-2 rounded-xl bg-white border border-slate-200 outline-hidden"
                  />
                  <button
                    type="submit"
                    disabled={mfaBusy}
                    className="px-4 py-2 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white font-semibold cursor-pointer"
                  >
                    Verify &amp; Activate
                  </button>
                </div>
              </form>
            )}

            {factors.length > 0 && (
              <div className="space-y-2.5">
                {factors.map((f) => (
                  <div
                    key={f.id}
                    className="p-3.5 rounded-2xl bg-[#F4F5F7] flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-zinc-950">{f.friendlyName}</div>
                      <div className="text-slate-500 capitalize">Status: {f.status}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const { error } = await getSupabase().auth.mfa.unenroll({ factorId: f.id });
                        if (error) onToast(error.message, 'error');
                        else {
                          setFactors((prev) => prev.filter((x) => x.id !== f.id));
                          onToast('Removed authenticator factor.');
                        }
                      }}
                      className="px-3 py-1 rounded-full bg-white text-amber-600 border border-amber-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  </div>
                ))}

                {feed.profile.aal !== 'aal2' && !enrollData && (
                  <form
                    onSubmit={(e) => void handleVerifyMfa(e)}
                    className="p-3.5 rounded-2xl bg-[#F4F5F7] border border-zinc-200 space-y-2 text-xs"
                  >
                    <div className="font-semibold text-zinc-950">
                      Elevate Current Session to AAL2
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={6}
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="6-digit TOTP"
                        className="flex-1 px-3 py-1.5 rounded-xl bg-white border border-zinc-200 outline-hidden"
                      />
                      <button
                        type="submit"
                        disabled={mfaBusy}
                        className="px-4 py-1.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white font-semibold cursor-pointer"
                      >
                        Elevate
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </section>

          <section className="lg:col-span-6 bg-white rounded-[24px] p-6 border border-zinc-200/80 shadow-xs space-y-4">
            <h2 className="text-base font-semibold text-zinc-950 inline-flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-600" />
              Change Portal Password
            </h2>
            <div className="space-y-3 text-xs">
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (minimum 12 characters)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
              <button
                type="button"
                onClick={async () => {
                  if (newPassword.length < 12) {
                    onToast('Password must be at least 12 characters.', 'error');
                    return;
                  }
                  if (newPassword !== confirmPassword) {
                    onToast('Passwords do not match.', 'error');
                    return;
                  }
                  const { error } = await getSupabase().auth.updateUser({ password: newPassword });
                  if (error) onToast(error.message, 'error');
                  else {
                    setNewPassword('');
                    setConfirmPassword('');
                    onToast('Password updated.');
                  }
                }}
                className="px-5 py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white font-semibold cursor-pointer"
              >
                Update Password
              </button>
            </div>
          </section>
        </div>
      )}

      {subTab === 'policy' && (
        <section className="bg-white rounded-[24px] p-6 border border-zinc-200/80 shadow-xs space-y-4 max-w-2xl">
          <h2 className="text-base font-semibold text-zinc-950">
            Academic &amp; Report Card Display Policy
          </h2>
          <p className="text-xs text-slate-500">
            Controls report card display rules, promotion benchmark, next term resumption date, and
            cover note attached to published cards.
          </p>
          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F4F5F7] cursor-pointer">
              <span className="font-medium text-zinc-950">
                Hold Report Card Publishing Until Fee Cleared
              </span>
              <input
                type="checkbox"
                checked={feeHold}
                onChange={(e) => setFeeHold(e.target.checked)}
                className="w-4 h-4 accent-[#18181B]"
              />
            </label>
            <label className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F4F5F7] cursor-pointer">
              <span className="font-medium text-zinc-950">
                Show Class Position to Parents on Report Cards
              </span>
              <input
                type="checkbox"
                checked={showPositions}
                onChange={(e) => setShowPositions(e.target.checked)}
                className="w-4 h-4 accent-[#18181B]"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-medium text-slate-700">
                  Promotion Suggestion Pass Mark (%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={passMark}
                  onChange={(e) => setPassMark(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Next Term Resumption Date</span>
                <input
                  type="date"
                  value={nextTermDate}
                  onChange={(e) => setNextTermDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
                />
              </label>
            </div>
            <label className="space-y-1 block">
              <span className="font-medium text-slate-700">Report Card Cover Note to Parents</span>
              <textarea
                rows={3}
                value={coverNote}
                onChange={(e) => setCoverNote(e.target.value)}
                placeholder="Resumption dates, next term fees reminder, and Headteacher closing note..."
                className="w-full p-3.5 rounded-2xl bg-[#F4F5F7] outline-hidden"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={async () => {
              try {
                await headteacherUpdateAcademicPolicy({
                  schoolId: feed.school.id,
                  feeHoldForReportCards: feeHold,
                  showPositionToParents: showPositions,
                  promotionPassMark: passMark,
                  nextTermDate: nextTermDate || undefined,
                  coverNote: coverNote || undefined,
                });
                await onRefresh();
                onToast('Saved academic & report card display policy.');
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Policy update failed', 'error');
              }
            }}
            className="px-5 py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" /> Save Academic Policy
          </button>
        </section>
      )}

      {subTab === 'notifications' && (
        <section className="bg-white rounded-[24px] p-6 border border-zinc-200/80 shadow-xs space-y-3 max-w-2xl">
          <h2 className="text-base font-semibold text-zinc-950 inline-flex items-center gap-2">
            <Bell className="w-4 h-4 text-zinc-800" />
            Headteacher Alert Preferences
          </h2>
          {[
            {
              key: 'marksSubmitted',
              label: 'Notify immediately when teachers submit mark sheets for approval',
            },
            { key: 'escalationsAlert', label: 'Highlight escalated parent or staff inbox threads' },
            {
              key: 'attendanceAlerts',
              label: 'Alert when classes miss morning attendance registers',
            },
            { key: 'leaveRequests', label: 'Notify on new teaching staff leave requests' },
            { key: 'termClosingReminders', label: 'Remind on term-closing checklist blockers' },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F4F5F7] text-xs cursor-pointer"
            >
              <span className="font-medium text-zinc-950">{item.label}</span>
              <input
                type="checkbox"
                checked={Boolean(prefs[item.key])}
                onChange={async () => {
                  const next = { ...prefs, [item.key]: !prefs[item.key] };
                  setPrefs(next);
                  try {
                    await headteacherUpdateNotificationPrefs(feed.school.id, next);
                    await onRefresh();
                    onToast('Saved notification preferences.');
                  } catch (err) {
                    setPrefs(prefs);
                    onToast(err instanceof Error ? err.message : 'Could not save prefs', 'error');
                  }
                }}
                className="w-4 h-4 accent-[#18181B]"
              />
            </label>
          ))}
        </section>
      )}

      {subTab === 'leave' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-5 bg-white rounded-[24px] p-6 border border-zinc-200/80 shadow-xs space-y-3 text-xs">
            <h2 className="text-base font-semibold text-zinc-950 inline-flex items-center gap-2">
              <Calendar className="w-4 h-4 text-zinc-800" /> Request Own Leave (To Owner)
            </h2>
            <input
              type="date"
              value={leaveFrom}
              onChange={(e) => setLeaveFrom(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
            />
            <input
              type="date"
              value={leaveTo}
              onChange={(e) => setLeaveTo(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
            />
            <textarea
              rows={3}
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              placeholder="Reason & deputy delegation cover note..."
              className="w-full p-3.5 rounded-2xl bg-[#F4F5F7] outline-hidden"
            />
            <button
              type="button"
              disabled={!leaveFrom || !leaveTo || leaveReason.trim().length < 5}
              onClick={async () => {
                try {
                  await headteacherRequestOwnLeave({
                    schoolId: feed.school.id,
                    startsOn: leaveFrom,
                    endsOn: leaveTo,
                    reason: leaveReason,
                  });
                  setLeaveFrom('');
                  setLeaveTo('');
                  setLeaveReason('');
                  await onRefresh();
                  onToast('Leave request submitted to Director / Owner.');
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Unable to submit leave', 'error');
                }
              }}
              className="w-full py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white font-semibold cursor-pointer disabled:opacity-45"
            >
              Submit Leave Request
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[24px] p-6 border border-zinc-200/80 shadow-xs space-y-3">
            <h2 className="text-base font-semibold text-zinc-950">My Leave History</h2>
            {feed.ownLeaveRequests.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No leave requests submitted.
              </p>
            ) : (
              <div className="space-y-2">
                {feed.ownLeaveRequests.map((l) => (
                  <div
                    key={l.id}
                    className="p-3.5 rounded-2xl bg-[#F4F5F7] flex justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-zinc-950">
                        {l.startsOn} → {l.endsOn}
                      </div>
                      <div className="text-slate-600">{l.reason}</div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-white font-semibold capitalize h-fit">
                      {l.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

/* eslint-disable @typescript-eslint/ban-ts-comment -- verbatim reference port, see below */
// @ts-nocheck - verbatim port of reference admin UI (was compiled without strict mode)
import { useEffect, useMemo, useState } from 'react';
import { getSupabase } from '@edutrack/api-client';
import {
  BookOpenCheck,
  Check,
  Clock,
  GraduationCap,
  HelpCircle,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquare,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  ActiveUserSession,
  SchoolClass,
  SchoolNavTab,
  StaffMember,
  StudentRecord,
} from '../data/schoolData';
import type { ActiveConsoleRole } from './SchoolNavbar';

export function SchoolSearchModal({
  open,
  onClose,
  students,
  staff,
  classes,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  students: StudentRecord[];
  staff: StaffMember[];
  classes: SchoolClass[];
  onNavigate: (tab: SchoolNavTab, subSection?: string) => void;
}) {
  const [query, setQuery] = useState('');

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sMatches = students
      .filter(
        (s) =>
          !q ||
          `${s.firstName} ${s.lastName}`.toLowerCase().includes(q) ||
          s.admissionNo.toLowerCase().includes(q) ||
          s.guardians.some((g) => g.phone.toLowerCase().includes(q))
      )
      .slice(0, 4)
      .map((s) => ({
        id: s.id,
        label: `${s.firstName} ${s.lastName}`,
        meta: `Student · ${s.admissionNo} · ${s.className}`,
        tab: 'Students' as SchoolNavTab,
      }));

    const stfMatches = staff
      .filter((st) => !q || st.name.toLowerCase().includes(q) || st.department.toLowerCase().includes(q))
      .slice(0, 2)
      .map((st) => ({
        id: st.id,
        label: st.name,
        meta: `Staff · ${st.title} · ${st.department}`,
        tab: 'People' as SchoolNavTab,
        sub: 'staff',
      }));

    const clsMatches = classes
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .slice(0, 2)
      .map((c) => ({
        id: c.id,
        label: c.name,
        meta: `Class · ${c.enrolled}/${c.capacity} · ${c.classTeacher}`,
        tab: 'Academics' as SchoolNavTab,
      }));

    const combined: {
      id: string;
      label: string;
      meta: string;
      tab: SchoolNavTab;
      sub?: string;
    }[] = [...sMatches, ...stfMatches, ...clsMatches];
    return combined;
  }, [query, students, staff, classes]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/35 backdrop-blur-xs flex items-start justify-center pt-10 sm:pt-20 px-3 sm:px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-[#E4E7EC] shadow-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 pb-3 border-b border-[#F1F3F6]">
          <Search className="w-4 h-4 text-[#64748B] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search students, admission #, guardian phone, staff, or classes..."
            className="flex-1 text-[14px] text-[#0F172A] placeholder-[#94A3B8] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-[#F3F4F8] hover:bg-[#E7E9F0] flex items-center justify-center text-[#475569] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 max-h-72 overflow-y-auto divide-y divide-[#F3F4F6]">
          {matches.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[#6B7280]">No records found.</p>
          ) : (
            matches.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onNavigate(m.tab, m.sub);
                  onClose();
                }}
                className="w-full py-2.5 px-2.5 flex items-center justify-between hover:bg-[#F4F5F8] rounded-[10px] transition-colors cursor-pointer text-left"
              >
                <div>
                  <p className="text-[13.5px] font-medium text-[#111827]">{m.label}</p>
                  <p className="text-[11.5px] text-[#6B7280]">{m.meta}</p>
                </div>
                <span className="text-[11.5px] font-medium text-[#6C47FF]">{m.tab}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function SchoolNotificationsPopover({
  open,
  items,
  onMarkAllRead,
  onClose,
  onNavigate,
}: {
  open: boolean;
  items: { id: string; title: string; detail: string; time: string; unread: boolean; tab: SchoolNavTab }[];
  onMarkAllRead: () => void;
  onClose: () => void;
  onNavigate: (tab: SchoolNavTab) => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40" onClick={onClose}>
      <div
        className="absolute inset-x-3 sm:inset-x-auto sm:right-6 top-18 sm:top-20 w-auto sm:w-96 max-h-[75vh] overflow-y-auto bg-white rounded-[20px] border border-[#E8EAF0] shadow-xl p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#F3F4F6]">
          <h3 className="text-[14.5px] font-semibold text-[#111827]">Admin Alerts &amp; Tasks</h3>
          <button
            type="button"
            onClick={onMarkAllRead}
            className="text-[12px] font-medium text-[#6C47FF] hover:text-[#5535E8] inline-flex items-center gap-1 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Mark all read
          </button>
        </div>

        <div className="divide-y divide-[#F3F4F6] mt-1">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                onNavigate(n.tab);
                onClose();
              }}
              className="w-full py-3 flex items-start justify-between gap-3 text-left hover:bg-[#FAFBFD] px-1.5 rounded-[8px] cursor-pointer"
            >
              <div>
                <p className="text-[13px] font-medium text-[#111827]">{n.title}</p>
                <p className="text-[12px] text-[#6B7280] mt-0.5">{n.detail}</p>
                <p className="text-[11px] text-[#9CA3AF] mt-1">{n.time}</p>
              </div>
              {n.unread && <span className="w-2 h-2 rounded-full bg-[#6C47FF] mt-1.5 shrink-0" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function UserProfileDropdown({
  open,
  schoolName,
  userName,
  userEmail,
  activeRole,
  activeSessions,
  onEndSession,
  onEndOtherSessions,
  onMfaVerified,
  onClose,
  onNavigate,
  onLogout,
}: {
  open: boolean;
  schoolName: string;
  userName?: string | undefined;
  userEmail?: string | undefined;
  activeRole: ActiveConsoleRole;
  activeSessions: ActiveUserSession[];
  onEndSession: (sessionId: string) => void;
  onEndOtherSessions: () => void;
  onMfaVerified?: () => void;
  onClose: () => void;
  onNavigate: (tab: SchoolNavTab, subSection?: string) => void;
  onLogout: () => void;
}) {
  const [hasTotp, setHasTotp] = useState<boolean | null>(null);
  const [aal, setAal] = useState<'aal1' | 'aal2'>('aal1');
  const [enrollSecret, setEnrollSecret] = useState<string | null>(null);
  const [enrollFactorId, setEnrollFactorId] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [mfaMsg, setMfaMsg] = useState<string | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const supabase = getSupabase();
    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      try {
        const token = data.session?.access_token ?? '';
        const payload = JSON.parse(atob(token.split('.')[1] ?? '')) as { aal?: string };
        setAal(payload.aal === 'aal2' ? 'aal2' : 'aal1');
      } catch {
        setAal('aal1');
      }
    });
    void supabase.auth.mfa
      .listFactors()
      .then(({ data }) => {
        if (!cancelled) setHasTotp((data?.totp?.length ?? 0) > 0);
      })
      .catch(() => {
        if (!cancelled) setHasTotp(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  const mySessions = activeSessions;

  const handleStartEnroll = async () => {
    setMfaBusy(true);
    setMfaMsg(null);
    try {
      const { data, error } = await getSupabase().auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Authenticator App',
      });
      if (error || !data) throw error ?? new Error('Unable to start MFA enrollment');
      setEnrollFactorId(data.id);
      setEnrollSecret(data.totp.secret);
    } catch (err) {
      setMfaMsg(err instanceof Error ? err.message : 'Unable to start MFA enrollment');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleVerifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = totpCode.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setMfaMsg('Enter a valid 6-digit code.');
      return;
    }
    setMfaBusy(true);
    setMfaMsg(null);
    try {
      const supabase = getSupabase();
      let factorId = enrollFactorId;
      if (!factorId) {
        const { data: factors } = await supabase.auth.mfa.listFactors();
        factorId = factors?.totp?.[0]?.id ?? null;
      }
      if (!factorId) throw new Error('No authenticator factor found.');
      const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId });
      if (chErr || !ch) throw chErr ?? new Error('Challenge failed');
      const { error: vErr } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: ch.id,
        code: cleaned,
      });
      if (vErr) throw vErr;
      setHasTotp(true);
      setAal('aal2');
      setEnrollSecret(null);
      setEnrollFactorId(null);
      setTotpCode('');
      setMfaMsg('Session elevated to MFA verified (aal2).');
      onMfaVerified?.();
    } catch (err) {
      setMfaMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setMfaBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40" onClick={onClose}>
      <div
        role="menu"
        aria-label="Administrator account menu"
        className="absolute inset-x-3 sm:inset-x-auto sm:right-6 top-16 sm:top-18 w-auto sm:w-[360px] max-h-[82vh] overflow-y-auto bg-white rounded-2xl border border-[#E4E7EC] shadow-xl p-4 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Account Details & Role Badge */}
        <div className="flex items-start gap-3 pb-3 border-b border-[#F1F3F6]">
          <span className="w-10 h-10 rounded-lg bg-[#5B3DF5] text-white text-[13px] font-semibold flex items-center justify-center shrink-0">
            {(userName ?? 'A')
              .split(' ')
              .filter(Boolean)
              .slice(0, 2)
              .map((w) => w[0])
              .join('')
              .toUpperCase() || 'A'}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-[14px] font-semibold text-[#0F172A] truncate">
                {userName ?? 'Administrator'}
              </p>
              <span className="text-[11.5px] font-semibold text-[#5B3DF5] whitespace-nowrap">
                · {activeRole}
              </span>
            </div>
            <p className="text-[12px] text-[#6B7280] truncate">{userEmail ?? ''}</p>
            <p className="text-[11px] text-[#4B5563] mt-1 truncate">
              {schoolName} · Whole School
            </p>
          </div>
        </div>

        {/* Active Sessions & Termination */}
        <div className="rounded-[14px] bg-[#F4F5F8] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-semibold text-[#374151] inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#6C47FF]" />
              Current Session ({mySessions.length})
            </span>
            <button
              type="button"
              onClick={onEndOtherSessions}
              className="text-[11px] font-medium text-[#E11D48] hover:underline cursor-pointer"
            >
              Sign out other devices
            </button>
          </div>

          <div className="space-y-1.5">
            {mySessions.map((s) => (
              <div
                key={s.id}
                className="px-2.5 py-2 rounded-[10px] bg-white border border-[#E8EAF0]/80 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[11.5px] font-medium text-[#111827] truncate">{s.device}</p>
                  <p className="text-[10.5px] text-[#6B7280] tabular-nums">
                    {s.location} · {s.ip} · {s.time}
                  </p>
                </div>
                {s.current ? (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#059669] text-[10px] font-semibold shrink-0">
                    Current
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onEndSession(s.id)}
                    className="px-2 py-0.5 rounded-full bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#E11D48] text-[10px] font-semibold shrink-0 cursor-pointer"
                  >
                    End
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* MFA (TOTP) Enrollment & Elevation */}
        <div className="rounded-[14px] bg-[#F4F5F8] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-semibold text-[#374151] inline-flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#6C47FF]" />
              Two-Factor Auth (TOTP)
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                aal === 'aal2'
                  ? 'bg-[#ECFDF5] text-[#059669]'
                  : 'bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              {aal === 'aal2' ? 'Verified (aal2)' : 'Standard (aal1)'}
            </span>
          </div>

          {aal !== 'aal2' && (
            <div className="space-y-2">
              {hasTotp === false && !enrollSecret && (
                <button
                  type="button"
                  disabled={mfaBusy}
                  onClick={() => void handleStartEnroll()}
                  className="w-full py-1.5 px-3 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-[11.5px] font-medium cursor-pointer"
                >
                  {mfaBusy ? 'Starting…' : 'Set Up Authenticator (TOTP)'}
                </button>
              )}
              {enrollSecret && (
                <div className="space-y-1 text-[11px] text-[#374151]">
                  <p>Add secret key to your authenticator app:</p>
                  <code className="block px-2 py-1 rounded bg-white border border-[#E2E4EC] font-mono break-all select-all">
                    {enrollSecret}
                  </code>
                </div>
              )}
              {(hasTotp === true || enrollSecret) && (
                <form onSubmit={(e) => void handleVerifyTotp(e)} className="flex gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="6-digit code"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                    className="flex-1 px-2.5 py-1 rounded-lg bg-white border border-[#E2E4EC] text-[12px] font-mono tracking-widest"
                  />
                  <button
                    type="submit"
                    disabled={mfaBusy}
                    className="px-3 py-1 rounded-lg bg-[#5B3DF5] text-white text-[11.5px] font-medium cursor-pointer"
                  >
                    {mfaBusy ? '…' : 'Verify'}
                  </button>
                </form>
              )}
            </div>
          )}
          {mfaMsg && <p className="text-[11px] text-[#4B5563]">{mfaMsg}</p>}
        </div>

        {/* Account & Console Navigation */}
        <div className="space-y-1 pt-0.5">
          <button
            type="button"
            onClick={() => {
              onNavigate('People', 'users');
              onClose();
            }}
            className="w-full min-h-[38px] text-left px-3 py-2 rounded-[12px] text-[12.5px] font-medium text-[#374151] hover:bg-[#F4F5F8] flex items-center justify-between transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#6B7280]" />
              Users, Roles &amp; Audit Log
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate('Settings');
              onClose();
            }}
            className="w-full min-h-[38px] text-left px-3 py-2 rounded-[12px] text-[12.5px] font-medium text-[#374151] hover:bg-[#F4F5F8] flex items-center justify-between transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Settings className="w-4 h-4 text-[#6B7280]" />
              Security &amp; School Settings
            </span>
          </button>
        </div>

        {/* Secure Logout */}
        <div className="pt-2 border-t border-[#F3F4F6]">
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="w-full min-h-[42px] px-3 py-2 rounded-[12px] bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#E11D48] text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign out securely
          </button>
        </div>
      </div>
    </div>
  );
}

export function MfaStepUpModal({
  pendingAction,
  onClose,
  onVerify,
}: {
  pendingAction: {
    title: string;
    permissionKey: string;
    detail: string;
  } | null;
  onClose: () => void;
  onVerify: (code: string) => Promise<void>;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!pendingAction) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleaned)) {
      setError('Enter a valid 6-digit authenticator code.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onVerify(cleaned);
      setCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0D0C22]/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        setCode('');
        setError('');
        onClose();
      }}
    >
      <div
        className="w-full max-w-md bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E8EAF0] shadow-2xl p-5 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-[12px] bg-[#F1EFFD] text-[#5B3DF5] flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-[16px] font-semibold text-[#111827]">
                Fresh Second-Factor Check
              </h3>
              <p className="text-[11.5px] text-[#6B7280] font-mono">
                Permission: {pendingAction.permissionKey}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setCode('');
              setError('');
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-[#F4F5F8] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-[14px] bg-[#F4F5F8] text-[12.5px] space-y-1">
          <p className="font-semibold text-[#111827]">{pendingAction.title}</p>
          <p className="text-[#4B5563]">{pendingAction.detail}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[12px] font-medium text-[#374151]">
                6-Digit Authenticator Code (TOTP)
              </label>
              <span className="text-[11px] font-medium text-[#6C47FF]">
                Enter code from your authenticator app
              </span>
            </div>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6));
                setError('');
              }}
              placeholder="000000"
              className="w-full px-4 py-2.5 rounded-[12px] bg-[#F4F5F8] text-center text-[18px] tracking-[0.35em] font-semibold text-[#111827] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6C47FF]"
            />
            {error && <p className="mt-1.5 text-[11.5px] text-[#E11D48] font-medium">{error}</p>}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setCode('');
                setError('');
                onClose();
              }}
              className="px-4 py-2 rounded-lg bg-[#F3F4F8] hover:bg-[#E7E9F0] text-[12.5px] font-medium text-[#334155] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#10B981]" />
              {busy ? 'Verifying…' : 'Verify & Proceed'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function HelpGuideModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  const openDecisions = [
    { decision: 'Term & year closing/unlocking rule', owner: 'Owner & Headteacher' },
    { decision: 'Annual result rule for missed term', owner: 'Owner & Headteacher' },
    { decision: 'Hold report cards for unpaid fees', owner: 'Owner' },
    { decision: 'Show class position to parents', owner: 'Owner' },
    { decision: 'Bulk SMS & export approval thresholds', owner: 'Owner' },
    { decision: 'Excel import undo window', owner: 'Owner & Developer' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0D0C22]/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E8EAF0] shadow-2xl p-5 sm:p-6 max-h-[88vh] overflow-y-auto space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#F3F4F6]">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-[10px] bg-[#F1EFFD] text-[#5B3DF5] flex items-center justify-center">
              <HelpCircle className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-[16px] font-semibold text-[#111827]">
                Administrator Role Boundaries &amp; Guide
              </h3>
              <p className="text-[12px] text-[#6B7280]">
                Whole-school governance, MFA protections &amp; Owner governance items
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#F4F5F8] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
          <div className="p-3.5 rounded-[14px] bg-[#ECFDF5] border border-[#A7F3D0] space-y-1.5">
            <p className="font-semibold text-[#065F46] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Permitted Scope
            </p>
            <ul className="space-y-1 text-[#047857] list-disc pl-4">
              <li>Students, Excel imports, promotions &amp; link verification</li>
              <li>Academic setup, marks approval &amp; report card publishing</li>
              <li>Daily/period attendance registers &amp; corrections</li>
              <li>Users, safe-limit roles, notices, reports &amp; term locking</li>
            </ul>
          </div>

          <div className="p-3.5 rounded-[14px] bg-[#FFF1F2] border border-[#FECDD3] space-y-1.5">
            <p className="font-semibold text-[#9F1239] inline-flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              Restricted Guardrails (Cannot Do)
            </p>
            <ul className="space-y-1 text-[#BE123C] list-disc pl-4">
              <li>Cannot record, verify, refund or edit fee payments</li>
              <li>Cannot view payroll, salaries or cashier sessions</li>
              <li>Cannot approve own submitted marks (Entrant != Approver)</li>
              <li>Cannot unlock closed terms or edit thresholds without Owner</li>
            </ul>
          </div>
        </div>

        <div className="p-4 rounded-[16px] bg-[#F4F5F8] space-y-2">
          <p className="text-[12.5px] font-semibold text-[#111827] inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#6C47FF]" />
            Pending School Governance Decisions (§19)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11.5px]">
            {openDecisions.map((d) => (
              <div key={d.decision} className="p-2.5 rounded-[10px] bg-white border border-[#E8EAF0]">
                <p className="font-medium text-[#111827]">{d.decision}</p>
                <p className="text-[#6B7280] mt-0.5">Needed from: {d.owner}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const DRAWER_NAV: { id: SchoolNavTab; label: string; desc: string; icon: typeof LayoutDashboard }[] = [
  { id: 'Dashboard', label: 'Overview', desc: 'Daily operations, charts & task inbox', icon: LayoutDashboard },
  { id: 'Students', label: 'Students & Guardians', desc: 'Profiles, Excel import, data quality', icon: Users },
  { id: 'Academics', label: 'Academics & Marks', desc: 'Marks approval, results, term closing', icon: BookOpenCheck },
  { id: 'People', label: 'Users, Roles & Security', desc: 'Staff directory, MFA & audit log', icon: UserCheck },
  { id: 'Comms', label: 'Comms, Finance & Reports', desc: 'Notices, read-only finance & exports', icon: MessageSquare },
  { id: 'Settings', label: 'School Settings', desc: 'Parent app rules, thresholds & retention', icon: Settings },
];

export function MobileNavDrawer({
  open,
  activeTab,
  schoolName,
  userName,
  activeRole,
  heldRoles,
  onSwitchRole,
  onClose,
  onSelectTab,
  onLogout,
}: {
  open: boolean;
  activeTab: SchoolNavTab;
  schoolName: string;
  userName?: string | undefined;
  activeRole: ActiveConsoleRole;
  heldRoles: { key: string; name: string }[];
  onSwitchRole: (roleKey: string) => void;
  onClose: () => void;
  onSelectTab: (tab: SchoolNavTab) => void;
  onLogout: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden flex" onClick={onClose}>
      <div className="fixed inset-0 bg-[#0D0C22]/35 backdrop-blur-[2px]" aria-hidden="true" />
      <aside
        aria-label="Mobile Navigation Drawer"
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-[86%] max-w-[320px] h-full bg-white border-r border-[#E8EAF0] shadow-2xl flex flex-col justify-between p-4 overflow-y-auto"
      >
        <div>
          <div className="flex items-center justify-between pb-4 border-b border-[#F3F4F6]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#7B52FF] to-[#5B3DF5] flex items-center justify-center text-white shrink-0">
                <GraduationCap className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-[#111827] truncate">EduTrack</p>
                <p className="text-[11px] text-[#6B7280] truncate">{schoolName}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation menu"
              className="w-9 h-9 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[#4B5563] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 p-2.5 rounded-[14px] bg-[#F4F5F8] flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-[#4B5563]">Role:</span>
            {heldRoles.length > 1 ? (
              <select
                value={heldRoles.find((r) => r.name === activeRole)?.key ?? heldRoles[0]?.key ?? 'administrator'}
                onChange={(e) => onSwitchRole(e.target.value)}
                className="px-2.5 py-1 rounded-full bg-white text-[11.5px] font-semibold text-[#111827]"
              >
                {heldRoles.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-white text-[11.5px] font-semibold text-[#111827]">
                {activeRole}
              </span>
            )}
          </div>

          <nav className="mt-3 space-y-1.5">
            {DRAWER_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    onClose();
                  }}
                  className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-[14px] flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#0D0C22] text-white'
                      : 'text-[#1F2937] hover:bg-[#F4F5F8]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#6C47FF]'}`}
                  />
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold truncate">{item.label}</p>
                    <p
                      className={`text-[11px] truncate ${
                        isActive ? 'text-white/75' : 'text-[#6B7280]'
                      }`}
                    >
                      {item.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 mt-4 border-t border-[#F3F4F6] space-y-2.5">
          <div className="px-3 py-2.5 rounded-[14px] bg-[#F4F5F8] flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[#5B3DF5] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
              {(userName ?? 'A')
                .split(' ')
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0])
                .join('')
                .toUpperCase() || 'A'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold text-[#111827] truncate">
                {userName ?? 'Administrator'}
              </p>
              <p className="text-[11px] text-[#64748B] font-medium truncate">
                {activeRole}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="w-full min-h-[42px] px-3 py-2 rounded-[12px] bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#E11D48] text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign out securely
          </button>
        </div>
      </aside>
    </div>
  );
}

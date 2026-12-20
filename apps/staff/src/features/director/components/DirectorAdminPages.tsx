import React, { useEffect, useState } from 'react';
import { getSupabase } from '@edutrack/api-client';
import {
  User,
  Building2,
  Mail,
  Phone,
  MapPin,
  ShieldCheck,
  Laptop,
  Smartphone,
  Bell,
  Download,
  RotateCcw,
  CheckCheck,
  ArrowRight,
  Users,
  Calendar,
  GraduationCap,
  Palette,
  Send,
  Trash2,
  LogOut,
  KeyRound,
} from 'lucide-react';
import type {
  ActiveSession,
  AdminChangeRequest,
  DirectorProfile,
  NotificationItem,
  SchoolRoleDefinition,
  SchoolSettingsSnapshot,
} from '../types/school';

/* ─── 1. Director Account & MFA Page ─── */
interface DirectorAccountPageProps {
  profile: DirectorProfile;
  sessions: ActiveSession[];
  pendingApprovalsCount: number;
  onRevokeSession: (sessionId: string) => void;
  onOpenSettingsView: () => void;
  onMfaVerified?: () => void;
  onLogout: () => void;
}

export const DirectorAccountPage: React.FC<DirectorAccountPageProps> = ({
  profile,
  sessions,
  pendingApprovalsCount,
  onRevokeSession,
  onOpenSettingsView,
  onMfaVerified,
  onLogout,
}) => {
  const [hasTotp, setHasTotp] = useState<boolean | null>(null);
  const [enrollSecret, setEnrollSecret] = useState<string | null>(null);
  const [enrollUri, setEnrollUri] = useState<string | null>(null);
  const [enrollFactorId, setEnrollFactorId] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [mfaMsg, setMfaMsg] = useState<string | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getSupabase()
      .auth.mfa.listFactors()
      .then(({ data }) => {
        if (!cancelled) setHasTotp((data?.totp?.length ?? 0) > 0);
      })
      .catch(() => {
        if (!cancelled) setHasTotp(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
      setEnrollUri(data.totp.uri);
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
      setMfaMsg('Enter the 6-digit code from your authenticator app.');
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
      if (!factorId) throw new Error('No TOTP factor found.');
      const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId });
      if (chErr || !ch) throw chErr ?? new Error('Challenge failed');
      const { error: vErr } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: ch.id,
        code: cleaned,
      });
      if (vErr) throw vErr;
      setHasTotp(true);
      setEnrollSecret(null);
      setEnrollUri(null);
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-5 flex flex-col gap-4">
        <section className="bg-white rounded-[24px] p-6 border border-black/[0.03] shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#FFF1E8] shadow-sm bg-[#2D3039] shrink-0">
              <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
                <rect width="64" height="64" fill="#2A303C" />
                <path d="M12 64 C12 48, 22 44, 32 44 C42 44, 52 48, 52 64 Z" fill="#1F242D" />
                <rect x="27" y="36" width="10" height="10" rx="4" fill="#D59775" />
                <ellipse cx="32" cy="27" rx="11" ry="13" fill="#E8B292" />
                <path d="M20 26 C20 13, 44 13, 44 26 C42 19, 36 17, 31 18 C25 18, 22 21, 20 26 Z" fill="#2B1D16" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[18px] font-semibold text-[#171717] truncate">
                  {profile.fullName}
                </h2>
                <ShieldCheck className="w-4 h-4 text-[#3A8D6B] shrink-0" />
              </div>
              <p className="text-[13px] text-[#666666] truncate">{profile.roleTitle}</p>
              <p className="text-[12px] text-[#FF6A1A] font-medium mt-0.5 truncate">
                {profile.schoolName}
              </p>
            </div>
          </div>

          <div className="mt-5 pt-5 border-t border-black/[0.06] space-y-2.5 text-[13px] text-[#4A4A4A]">
            <div className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-[#888888] shrink-0" />
              <span className="truncate">{profile.email}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-[#888888] shrink-0" />
              <span className="tabular-nums">{profile.phone}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <MapPin className="w-4 h-4 text-[#888888] shrink-0" />
              <span>{profile.campus}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Building2 className="w-4 h-4 text-[#888888] shrink-0" />
              <span className="tabular-nums">School Reg: {profile.registrationId}</span>
            </div>
          </div>
        </section>

        <section className="bg-[#161616] text-white rounded-[24px] p-6">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#FF6A1A]">MFA Mandatory Policy</span>
            <ShieldCheck className="w-4 h-4 text-[#4ADE80]" />
          </div>
          <h3 className="text-[19px] font-semibold mt-1.5">Proprietor Oversight Scope</h3>
          <p className="text-[12.5px] text-white/70 mt-1 leading-relaxed">
            {profile.mfaMethod}. All high-value approvals, fee overrides, and sensitive report exports require MFA confirmation.
          </p>
          <div className="mt-4 pt-4 border-t border-white/10 text-[12px] text-white/75 flex justify-between">
            <span>{profile.mfaLastVerified}</span>
            <span className="font-semibold text-[#FF8C4C] tabular-nums">
              {pendingApprovalsCount} pending
            </span>
          </div>

          {profile.mfaMethod.includes('aal1') && (
            <div className="mt-4 p-3.5 rounded-2xl bg-white/8 border border-white/12 space-y-2.5">
              <div className="flex items-center gap-2 text-[12px] font-semibold text-[#FF8C4C]">
                <KeyRound className="w-3.5 h-3.5" />
                <span>
                  {hasTotp === false
                    ? 'Enroll Authenticator App (Required for Sensitive Actions)'
                    : 'Verify TOTP Code to Elevate Session (aal2)'}
                </span>
              </div>
              {hasTotp === false && !enrollSecret && (
                <button
                  type="button"
                  disabled={mfaBusy}
                  onClick={() => void handleStartEnroll()}
                  className="w-full py-2 px-3 rounded-full bg-[#FF6A1A] hover:bg-[#EA5D0B] text-white text-[12px] font-semibold cursor-pointer"
                >
                  {mfaBusy ? 'Starting…' : 'Set Up Authenticator (TOTP)'}
                </button>
              )}
              {enrollSecret && (
                <div className="space-y-1.5 text-[11.5px] text-white/80">
                  <p>Add this secret key to your authenticator app:</p>
                  <code className="block px-2.5 py-1.5 rounded-lg bg-black/40 text-[#FF8C4C] font-mono break-all select-all">
                    {enrollSecret}
                  </code>
                  {enrollUri && (
                    <p className="text-[10.5px] text-white/50 break-all">{enrollUri}</p>
                  )}
                </div>
              )}
              {(hasTotp === true || enrollSecret) && (
                <form onSubmit={(e) => void handleVerifyTotp(e)} className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="6-digit code"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                    className="flex-1 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-[12.5px] font-mono tracking-widest text-white placeholder:text-white/40 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={mfaBusy}
                    className="px-3.5 py-1.5 rounded-full bg-[#FF6A1A] hover:bg-[#EA5D0B] text-white text-[12px] font-semibold cursor-pointer"
                  >
                    {mfaBusy ? '…' : 'Verify'}
                  </button>
                </form>
              )}
              {mfaMsg && <p className="text-[11.5px] text-[#FF8C4C]">{mfaMsg}</p>}
            </div>
          )}

          <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={onOpenSettingsView}
              className="flex-1 py-2.5 px-4 rounded-full bg-white hover:bg-[#EFEFEF] text-[#171717] text-[13px] font-semibold cursor-pointer"
            >
              Inspect School Settings
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[13px] font-semibold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out</span>
            </button>
          </div>
        </section>
      </div>

      <div className="lg:col-span-7 space-y-4">
        <section className="bg-white rounded-[24px] p-6 border border-black/[0.03]">
          <div className="flex items-center gap-2.5 mb-3">
            <User className="w-4 h-4 text-[#FF6A1A]" />
            <h2 className="text-[16px] font-semibold text-[#171717]">
              Separation of Duties Summary
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px]">
            <div className="p-4 rounded-2xl bg-[#F2F7F4] border border-[#3A8D6B]/15">
              <div className="font-semibold text-[#1E563F] mb-1.5">Authorized Actions</div>
              <ul className="space-y-1 text-[#2E6B52]">
                <li>• View all Academic, Finance, Faculty &amp; Governance dashboards</li>
                <li>• Approve refunds, purchases, payroll, admissions & discounts</li>
                <li>• Sign off daily reconciliations & result release overrides</li>
                <li>• Send all-parent / all-staff notices & export logged reports</li>
              </ul>
            </div>
            <div className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#DC2626]/15">
              <div className="font-semibold text-[#991B1B] mb-1.5">Restricted (Cannot Do)</div>
              <ul className="space-y-1 text-[#7F1D1D]">
                <li>• Cannot enter or edit student academic marks</li>
                <li>• Cannot record cashier tuition payments</li>
                <li>• Cannot modify student master records directly</li>
                <li>• Cannot configure grading, fee policy, or RBAC directly</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="bg-white rounded-[24px] p-6 border border-black/[0.03]">
          <h2 className="text-[16px] font-semibold text-[#171717] mb-3.5">
            Active Authenticated Sessions
          </h2>
          <div className="divide-y divide-black/[0.05]">
            {sessions.map((session) => (
              <div
                key={session.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#F5F5F5] flex items-center justify-center text-[#333333]">
                    {session.device.toLowerCase().includes('ipad') ? (
                      <Smartphone className="w-4 h-4" />
                    ) : (
                      <Laptop className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <div className="text-[13.5px] font-medium text-[#171717]">
                      {session.device}
                    </div>
                    <div className="text-[12px] text-[#777777]">
                      {session.location} · {session.lastSeen}
                    </div>
                  </div>
                </div>

                {session.current ? (
                  <span className="text-[12px] font-semibold text-[#3A8D6B]">
                    Current MFA Session
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRevokeSession(session.id)}
                    className="px-3 py-1.5 rounded-full bg-[#F4F4F4] hover:bg-[#FEE2E2] hover:text-[#DC2626] text-[12px] font-medium text-[#333333] cursor-pointer"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

/* ─── 2. School Settings (View) & Roles and Access (View) ─── */
interface RolesAndSettingsReadOnlyProps {
  roles: SchoolRoleDefinition[];
  schoolSettings: SchoolSettingsSnapshot;
  changeRequests: AdminChangeRequest[];
  hideNumbers: boolean;
  focusSection?: 'all' | 'roles' | 'settings';
  onToggleHideNumbers: () => void;
  onRequestAdminChange: (area: 'Roles & Access' | 'School Settings') => void;
  onExportSummary: () => void;
  onResetLayout: () => void;
}

export const RolesAndSettingsReadOnlyView: React.FC<RolesAndSettingsReadOnlyProps> = ({
  roles,
  schoolSettings,
  changeRequests,
  hideNumbers,
  focusSection = 'all',
  onToggleHideNumbers,
  onRequestAdminChange,
  onExportSummary,
  onResetLayout,
}) => {
  const showRoles = focusSection === 'all' || focusSection === 'roles';
  const showSettings = focusSection === 'all' || focusSection === 'settings';

  return (
    <div className="space-y-4">
      {/* Roles & Access (Read-Only) */}
      {showRoles && (
        <section className="bg-white rounded-[24px] p-6 border border-black/[0.03]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <Users className="w-5 h-5 text-[#FF6A1A]" />
              <div>
                <h2 className="text-[16.5px] font-semibold text-[#171717]">
                  Roles & Access (Read-Only View)
                </h2>
                <p className="text-[12px] text-[#777777]">
                  Inspect who holds each school role and which permissions each role has
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onRequestAdminChange('Roles & Access')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#191919] hover:bg-[#2C2C2C] text-white text-[12.5px] font-medium cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[#FF6A1A]" />
              Request Change via Administrator
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {roles.map((role) => (
              <div
                key={role.id}
                className="p-4 rounded-2xl bg-[#FAFAFA] border border-black/[0.05] flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[14.5px] font-semibold text-[#171717]">{role.roleName}</h3>
                    <span className="text-[11.5px] font-medium text-[#FF6A1A]">
                      {role.holderCount} assigned
                    </span>
                  </div>
                  <div className="text-[12px] text-[#555555] mt-1">
                    Holders: <strong className="text-[#171717]">{role.holders.join(', ')}</strong> ·{' '}
                    {role.scope}
                  </div>
                  <ul className="mt-2.5 space-y-1 text-[12px] text-[#444444]">
                    {role.permissions.map((perm) => (
                      <li key={perm}>• {perm}</li>
                    ))}
                  </ul>
                </div>
                <div className="mt-3 pt-2.5 border-t border-black/[0.05] text-[11.5px] text-[#7F1D1D]">
                  Restriction: {role.restrictions}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* School Settings (Read-Only) + Privacy & Admin Change Log */}
      {showSettings && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-8 bg-white rounded-[24px] p-6 border border-black/[0.03] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16.5px] font-semibold text-[#171717]">
                  School Settings (Read-Only View)
                </h2>
                <p className="text-[12px] text-[#777777]">
                  Calendar, grading scheme, fee policy, and branding as currently configured
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRequestAdminChange('School Settings')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FFF1E8] hover:bg-[#FFE4D4] text-[#C2410C] text-[12.5px] font-semibold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Request Setting Change
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
              <div className="p-4 rounded-2xl bg-[#F8F8F8] space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-[#171717]">
                  <Calendar className="w-4 h-4 text-[#FF6A1A]" />
                  Academic Calendar
                </div>
                <div className="text-[#555555]">Year: {schoolSettings.academicYear}</div>
                <div className="text-[#555555]">Active Term: {schoolSettings.currentTerm}</div>
                <div className="text-[#555555]">Dates: {schoolSettings.termDates}</div>
                <div className="text-[#555555]">Break: {schoolSettings.nextHoliday}</div>
              </div>

              <div className="p-4 rounded-2xl bg-[#F8F8F8] space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-[#171717]">
                  <Palette className="w-4 h-4 text-[#FF6A1A]" />
                  Fee Policy & Branding
                </div>
                <div className="text-[#555555]">
                  Grace Period:{' '}
                  {schoolSettings.feePolicy.gracePeriodDays != null
                    ? `${schoolSettings.feePolicy.gracePeriodDays} days`
                    : '—'}{' '}
                  · Late fee:{' '}
                  {schoolSettings.feePolicy.latePenaltyPct != null
                    ? `${schoolSettings.feePolicy.latePenaltyPct}%`
                    : '—'}
                </div>
                <div className="text-[#555555]">
                  Sibling Discount:{' '}
                  {schoolSettings.feePolicy.siblingDiscountPct != null
                    ? `${schoolSettings.feePolicy.siblingDiscountPct}%`
                    : '—'}{' '}
                  · Bursar Cash Cap:{' '}
                  {schoolSettings.feePolicy.bursarDailyCashLimit != null
                    ? `GH₵${schoolSettings.feePolicy.bursarDailyCashLimit.toLocaleString()}`
                    : '—'}
                </div>
                <div className="text-[#555555]">
                  School: {schoolSettings.schoolName} · &ldquo;{schoolSettings.motto}&rdquo;
                </div>
                {(schoolSettings.branding.primaryColor ||
                  schoolSettings.branding.accentColor ||
                  schoolSettings.branding.crestLabel) && (
                  <div className="flex items-center gap-3 pt-1 text-[12px] text-[#555555]">
                    {schoolSettings.branding.primaryColor && (
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="w-3 h-3 rounded-full border border-black/10"
                          style={{ backgroundColor: schoolSettings.branding.primaryColor }}
                        />
                        Primary
                      </span>
                    )}
                    {schoolSettings.branding.accentColor && (
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="w-3 h-3 rounded-full border border-black/10"
                          style={{ backgroundColor: schoolSettings.branding.accentColor }}
                        />
                        Accent
                      </span>
                    )}
                    {schoolSettings.branding.crestLabel && (
                      <span className="truncate">{schoolSettings.branding.crestLabel}</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2 font-semibold text-[13.5px] text-[#171717] mb-2.5">
                <GraduationCap className="w-4 h-4 text-[#FF6A1A]" />
                Active Grading Scheme (Locked)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-[12px]">
                {schoolSettings.gradingScheme.map((g) => (
                  <div key={g.grade} className="p-3 rounded-xl bg-[#FAFAFA] border border-black/[0.05]">
                    <div className="font-semibold text-[#171717]">{g.grade}</div>
                    <div className="text-[#FF6A1A] font-medium tabular-nums mt-0.5">{g.range}</div>
                    <div className="text-[#777777] mt-0.5">{g.remark}</div>
                  </div>
                ))}
              </div>
            </div>

            {changeRequests.length > 0 && (
              <div className="pt-3 border-t border-black/[0.06]">
                <h3 className="text-[13px] font-semibold text-[#171717] mb-2">
                  Submitted Change Requests to System Admin
                </h3>
                <div className="space-y-1.5 text-[12px]">
                  {changeRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F8F8F8]"
                    >
                      <span className="text-[#222222]">
                        <strong>{req.targetArea}:</strong> {req.summary}
                      </span>
                      <span className="text-[#3A8D6B] font-medium shrink-0">
                        {req.status} · {req.submittedAt}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Director Display Preferences & Diagnostics */}
          <section className="lg:col-span-4 bg-white rounded-[24px] p-6 border border-black/[0.03] space-y-3">
            <h2 className="text-[16px] font-semibold text-[#171717]">
              Director Oversight Controls
            </h2>
            <p className="text-[12.5px] text-[#666666] leading-relaxed">
              Toggle boardroom privacy masking or export a controlled whole-school summary.
            </p>

            <button
              type="button"
              onClick={onToggleHideNumbers}
              className="w-full py-2.5 px-4 rounded-full bg-[#F4F4F4] hover:bg-[#EAEAEA] text-[13px] font-medium text-[#171717] cursor-pointer"
            >
              {hideNumbers ? 'Show School Figures' : 'Mask School Figures (Privacy)'}
            </button>

            <button
              type="button"
              onClick={onExportSummary}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#191919] hover:bg-[#2C2C2C] text-white text-[13px] font-medium cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export Controlled Overview CSV
            </button>

            <button
              type="button"
              onClick={onResetLayout}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#F4F4F4] hover:bg-[#EAEAEA] text-[13px] font-medium text-[#171717] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset View Layout
            </button>
          </section>
        </div>
      )}
    </div>
  );
};

/* ─── 3. School Notifications Center ─── */
interface NotificationsCenterPageProps {
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onToggleRead: (id: string) => void;
  onDeleteNotification: (id: string) => void;
  onClearRead: () => void;
  onJumpToApprovals: () => void;
}

export const NotificationsCenterPage: React.FC<NotificationsCenterPageProps> = ({
  notifications,
  onMarkAllRead,
  onToggleRead,
  onDeleteNotification,
  onClearRead,
  onJumpToApprovals,
}) => {
  const [filter, setFilter] = useState<
    'All' | 'Unread' | 'Approvals' | 'Security' | 'Academic' | 'Finance'
  >('All');

  const unreadCount = notifications.filter((n) => n.unread).length;
  const filtered = notifications.filter((item) => {
    if (filter === 'Unread') return item.unread;
    if (filter === 'All') return true;
    return item.category === filter;
  });

  return (
    <div className="bg-white rounded-[24px] p-6 border border-black/[0.03] shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-[#FFF3EB] flex items-center justify-center text-[#FF6A1A]">
            <Bell className="w-4 h-4 stroke-[2]" />
          </div>
          <div>
            <h2 className="text-[17px] font-semibold text-[#171717]">
              School Director Notifications
            </h2>
            <p className="text-[12.5px] text-[#777777]">
              {unreadCount > 0
                ? `${unreadCount} unread alert${unreadCount > 1 ? 's' : ''} across approvals, security, and academics`
                : 'All notifications read'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F4F4F4] hover:bg-[#EAEAEA] text-[12.5px] font-medium text-[#171717] cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Mark All Read
          </button>
          <button
            type="button"
            onClick={onClearRead}
            className="px-3.5 py-2 rounded-full bg-white border border-black/[0.06] hover:bg-[#F7F7F7] text-[12.5px] font-medium text-[#555555] cursor-pointer"
          >
            Clear Read
          </button>
          <button
            type="button"
            onClick={onJumpToApprovals}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#191919] text-white text-[12.5px] font-medium cursor-pointer"
          >
            <span>Approvals Queue</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-4">
        {(['All', 'Unread', 'Approvals', 'Security', 'Academic', 'Finance'] as const).map(
          (tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab
                  ? 'bg-[#191919] text-white'
                  : 'bg-[#F4F4F4] text-[#555555] hover:text-[#171717]'
              }`}
            >
              {tab}
              {tab === 'Unread' && unreadCount > 0 ? ` (${unreadCount})` : ''}
            </button>
          )
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center rounded-2xl bg-[#FAFAFA] border border-black/[0.04]">
          <p className="text-[14px] font-medium text-[#171717]">No notifications in this view.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => (
            <div
              key={item.id}
              className={`p-4 rounded-2xl border flex flex-wrap sm:flex-nowrap items-start justify-between gap-3 ${
                item.unread
                  ? 'bg-[#FFF8F3] border-[#FF6A1A]/20'
                  : 'bg-[#FAFAFA] border-black/[0.04]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[14px] font-semibold text-[#171717]">{item.title}</span>
                  <span className="text-[11.5px] text-[#777777]">
                    · {item.category} · {item.time}
                  </span>
                </div>
                <p className="text-[13px] text-[#555555] mt-1">{item.detail}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleRead(item.id)}
                  className="px-3 py-1.5 rounded-full bg-white border border-black/[0.06] text-[12px] font-medium text-[#333333] cursor-pointer"
                >
                  {item.unread ? 'Mark Read' : 'Mark Unread'}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteNotification(item.id)}
                  aria-label="Delete notification"
                  className="w-8 h-8 rounded-full bg-white border border-black/[0.06] hover:bg-[#FEE2E2] hover:text-[#DC2626] flex items-center justify-center text-[#666666] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

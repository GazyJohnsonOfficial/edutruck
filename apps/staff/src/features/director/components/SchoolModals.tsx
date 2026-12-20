import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  Lock,
  Megaphone,
  Calendar,
  FileText,
  Send,
  AlertCircle,
  UserCheck,
  TrendingUp,
  CalendarCheck,
  ArrowRight,
  Users,
} from 'lucide-react';
import { getSupabase } from '@edutrack/api-client';
import type {
  ApprovalRequest,
  AttendanceOutlier,
  CurrencyCode,
  DailyCollectionTrend,
  DelegationScope,
  ReadyReport,
  TimeframeOption} from '../types/school';
import { formatCompactMoney, formatMoney } from '../types/school';
import { InlineFieldError } from './ErrorStateBanner';
import { AnimatedMoney, AnimatedNumber } from './AnimatedNumber';

/* ─── 1. MFA Verification Modal (Required for Sensitive Director Approvals & Exports) ─── */
interface MfaApprovalModalProps {
  pendingRequest: ApprovalRequest | null;
  pendingTitle?: string | undefined;
  currency: CurrencyCode;
  onClose: () => void;
  onVerified: () => void | Promise<void>;
}

export const MfaApprovalModal: React.FC<MfaApprovalModalProps> = ({
  pendingRequest,
  pendingTitle,
  currency,
  onClose,
  onVerified,
}) => {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCode('');
    setError(null);
    setBusy(false);
  }, [pendingRequest, pendingTitle]);

  if (!pendingRequest && !pendingTitle) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const supabase = getSupabase();
      const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
      if (listErr) throw listErr;
      const totp = factors?.totp?.[0];
      if (!totp) {
        setError('No authenticator factor enrolled. Enroll TOTP in Director Profile first.');
        setBusy(false);
        return;
      }
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({
        factorId: totp.id,
      });
      if (chErr) throw chErr;
      const { error: vErr } = await supabase.auth.mfa.verify({
        factorId: totp.id,
        challengeId: challenge.id,
        code: cleaned,
      });
      if (vErr) throw vErr;
      await onVerified();
      setBusy(false);
      onClose();
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : 'Authenticator verification failed.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="MFA Verification Required"
        className="w-full max-w-md bg-white rounded-[24px] p-6 shadow-2xl border border-black/[0.06] animate-fade-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#FFF3EB] flex items-center justify-center text-[#FF6A1A]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[16.5px] font-semibold text-[#171717]">
                Director MFA Sign-Off Required
              </h3>
              <p className="text-[11.5px] text-[#777777]">
                Proprietor policy requires 2FA verification for this action
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close MFA modal"
            className="w-8 h-8 rounded-full bg-[#F4F4F4] hover:bg-[#EAEAEA] flex items-center justify-center text-[#444] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#F8F8F8] border border-black/[0.05] mb-4">
          <div className="text-[13.5px] font-semibold text-[#171717]">
            {pendingRequest ? pendingRequest.title : pendingTitle}
          </div>
          {pendingRequest && (
            <div className="mt-1 text-[12px] text-[#666666]">
              {pendingRequest.category} · Requested by {pendingRequest.requestedBy}
              {pendingRequest.amount !== null && (
                <span className="font-semibold text-[#171717] tabular-nums">
                  {' '}
                  · {formatMoney(pendingRequest.amount, currency, { decimals: 0 })}
                </span>
              )}
            </div>
          )}
        </div>

        <form noValidate onSubmit={handleConfirm} className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[12.5px] font-medium text-[#555555]">
                6-Digit Authenticator Code (TOTP)
              </label>
              <span className="text-[11.5px] font-medium text-[#777777]">
                From your authenticator app
              </span>
            </div>
            <input
              type="text"
              maxLength={6}
              inputMode="numeric"
              placeholder="Enter 6-digit code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, ''));
                if (error) setError(null);
              }}
              className={`w-full px-4 py-2.5 rounded-xl bg-[#F6F6F6] border text-[16px] font-mono tracking-[0.25em] text-[#171717] focus:outline-none focus:bg-white ${
                error ? 'border-[#DC2626]' : 'border-black/[0.06] focus:border-[#FF6A1A]'
              }`}
            />
            <InlineFieldError message={error} />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full bg-[#F3F3F3] hover:bg-[#EAEAEA] text-[13px] font-medium text-[#333333] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#191919] hover:bg-[#2A2A2A] disabled:opacity-50 text-white text-[13px] font-semibold cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-[#FF6A1A]" />
              {busy ? 'Verifying…' : 'Verify & Authorize'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ─── 2. Quick Notice Modal (All Parents / All Staff) ─── */
interface NoticeComposerModalProps {
  open: boolean;
  onClose: () => void;
  onSendNotice: (payload: {
    audience: 'All Parents' | 'All Staff' | 'Parents & Staff';
    subject: string;
    body: string;
  }) => void;
}

export const NoticeComposerModal: React.FC<NoticeComposerModalProps> = ({
  open,
  onClose,
  onSendNotice,
}) => {
  const [audience, setAudience] = useState<'All Parents' | 'All Staff' | 'Parents & Staff'>(
    'All Parents'
  );
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<{ subject?: string | undefined; body?: string | undefined }>({});

  useEffect(() => {
    if (open) {
      setSubject('');
      setBody('');
      setErrors({});
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: typeof errors = {};
    if (!subject.trim()) errs.subject = 'Enter a clear notice subject.';
    if (body.trim().length < 10) errs.body = 'Notice message must be at least 10 characters.';
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    onSendNotice({
      audience,
      subject: subject.trim(),
      body: body.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Broadcast School Notice"
        className="w-full max-w-lg bg-white rounded-[24px] p-6 shadow-2xl border border-black/[0.06] animate-fade-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#FFF3EB] flex items-center justify-center text-[#FF6A1A]">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[17px] font-semibold text-[#171717]">Send Official Notice</h3>
              <p className="text-[12px] text-[#777777]">
                Broadcasts are delivered immediately and logged in message history
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notice modal"
            className="w-8 h-8 rounded-full bg-[#F4F4F4] hover:bg-[#EAEAEA] flex items-center justify-center text-[#444] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
              Audience
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['All Parents', 'All Staff', 'Parents & Staff'] as const).map((aud) => (
                <button
                  key={aud}
                  type="button"
                  onClick={() => setAudience(aud)}
                  className={`py-2 px-2 rounded-xl text-[12.5px] font-medium cursor-pointer transition-colors ${
                    audience === aud
                      ? 'bg-[#191919] text-white'
                      : 'bg-[#F5F5F5] text-[#444444] hover:bg-[#EAEAEA]'
                  }`}
                >
                  {aud}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
              Subject
            </label>
            <input
              type="text"
              placeholder="e.g. Term 1 Closing Assembly & Fee Reminder"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                if (errors.subject) setErrors((p) => ({ ...p, subject: undefined }));
              }}
              className={`w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F7] border text-[13.5px] focus:outline-none focus:bg-white ${
                errors.subject ? 'border-[#DC2626]' : 'border-black/[0.06] focus:border-[#FF6A1A]'
              }`}
            />
            <InlineFieldError message={errors.subject} />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
              Message
            </label>
            <textarea
              rows={4}
              placeholder="Write your official communication..."
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (errors.body) setErrors((p) => ({ ...p, body: undefined }));
              }}
              className={`w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F7] border text-[13.5px] focus:outline-none focus:bg-white ${
                errors.body ? 'border-[#DC2626]' : 'border-black/[0.06] focus:border-[#FF6A1A]'
              }`}
            />
            <InlineFieldError message={errors.body} />
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full bg-[#F3F3F3] hover:bg-[#EAEAEA] text-[13px] font-medium text-[#333333] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#FF6A1A] hover:bg-[#EA5D0B] text-white text-[13px] font-semibold cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Send Notice
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ─── 3. Schedule Email Report Modal ─── */
interface ScheduleReportModalProps {
  report: ReadyReport | null;
  onClose: () => void;
  onSaveSchedule: (
    reportId: string,
    frequency: ReadyReport['scheduleFrequency'],
    recipient: string
  ) => void;
}

export const ScheduleReportModal: React.FC<ScheduleReportModalProps> = ({
  report,
  onClose,
  onSaveSchedule,
}) => {
  const [frequency, setFrequency] = useState<ReadyReport['scheduleFrequency']>('Weekly');
  const [recipient, setRecipient] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);

  useEffect(() => {
    if (report) {
      setFrequency(report.scheduleFrequency === 'None' ? 'Weekly' : report.scheduleFrequency);
      setRecipient(report.scheduledRecipient);
      setEmailError(null);
    }
  }, [report]);

  if (!report) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (frequency !== 'None' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.trim())) {
      setEmailError('Enter a valid destination email address.');
      return;
    }
    onSaveSchedule(report.id, frequency, recipient.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Schedule Email Report"
        className="w-full max-w-md bg-white rounded-[24px] p-6 shadow-2xl border border-black/[0.06] animate-fade-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#FFF3EB] flex items-center justify-center text-[#FF6A1A]">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[16.5px] font-semibold text-[#171717]">Schedule Email Delivery</h3>
              <p className="text-[12px] text-[#777777]">{report.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close schedule modal"
            className="w-8 h-8 rounded-full bg-[#F4F4F4] hover:bg-[#EAEAEA] flex items-center justify-center text-[#444] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
              Delivery Cadence
            </label>
            <select
              value={frequency}
              onChange={(e) =>
                setFrequency(e.target.value as ReadyReport['scheduleFrequency'])
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F7] border border-black/[0.06] text-[13.5px] font-medium focus:outline-none focus:border-[#FF6A1A]"
            >
              <option value="Weekly">Weekly (Monday 07:00 AM)</option>
              <option value="Monthly">Monthly (1st of Month)</option>
              <option value="End of Term">End of Term</option>
              <option value="None">Pause Email Schedule</option>
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
              Recipient Email
            </label>
            <input
              type="email"
              value={recipient}
              onChange={(e) => {
                setRecipient(e.target.value);
                if (emailError) setEmailError(null);
              }}
              className={`w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F7] border text-[13.5px] focus:outline-none focus:bg-white ${
                emailError ? 'border-[#DC2626]' : 'border-black/[0.06] focus:border-[#FF6A1A]'
              }`}
            />
            <InlineFieldError message={emailError} />
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full bg-[#F3F3F3] hover:bg-[#EAEAEA] text-[13px] font-medium text-[#333333] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-full bg-[#191919] hover:bg-[#2A2A2A] text-white text-[13px] font-semibold cursor-pointer"
            >
              Save Schedule
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ─── 4. Request Admin Change Modal (Enforces Cannot Configure Directly) ─── */
interface RequestAdminChangeModalProps {
  area: 'Roles & Access' | 'School Settings' | null;
  onClose: () => void;
  onSubmitRequest: (area: 'Roles & Access' | 'School Settings', summary: string) => void;
}

export const RequestAdminChangeModal: React.FC<RequestAdminChangeModalProps> = ({
  area,
  onClose,
  onSubmitRequest,
}) => {
  const [summary, setSummary] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSummary('');
    setError(null);
  }, [area]);

  if (!area) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (summary.trim().length < 8) {
      setError('Describe the requested change for the System Administrator.');
      return;
    }
    onSubmitRequest(area, summary.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Request Change Through Administrator"
        className="w-full max-w-md bg-white rounded-[24px] p-6 shadow-2xl border border-black/[0.06] animate-fade-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#FFF3EB] flex items-center justify-center text-[#FF6A1A]">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-[16px] font-semibold text-[#171717]">
                Request {area} Change
              </h3>
              <p className="text-[11.5px] text-[#777777]">
                Routed to System Administrator (D. Kowalski)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full bg-[#F4F4F4] hover:bg-[#EAEAEA] flex items-center justify-center text-[#444] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div className="p-3 rounded-2xl bg-[#F8F8F8] text-[12px] text-[#555555] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-[#FF6A1A] shrink-0 mt-0.5" />
            <span>
              To preserve separation of duties, the Proprietor reviews configuration and submits formal change tickets to the System Administrator.
            </span>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
              Requested Change Details
            </label>
            <textarea
              rows={3}
              placeholder={
                area === 'Roles & Access'
                  ? 'e.g. Grant Interim Bursar read access to Aged Arrears reports'
                  : 'e.g. Update Term 2 sibling discount policy from 15% to 18%'
              }
              value={summary}
              onChange={(e) => {
                setSummary(e.target.value);
                if (error) setError(null);
              }}
              className={`w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F7] border text-[13.5px] focus:outline-none focus:bg-white ${
                error ? 'border-[#DC2626]' : 'border-black/[0.06] focus:border-[#FF6A1A]'
              }`}
            />
            <InlineFieldError message={error} />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full bg-[#F3F3F3] text-[13px] font-medium text-[#333333] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full bg-[#191919] text-white text-[13px] font-semibold cursor-pointer"
            >
              Submit to Admin
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ─── 5. Executive Term Brief Modal ─── */
interface TermBriefModalProps {
  open: boolean;
  currency: CurrencyCode;
  schoolName: string;
  termLabel?: string | undefined;
  feesCollected: number;
  arrears: number;
  attendanceRate: number;
  schoolMeanScore: number;
  missingMarksCount: number;
  unusualAlertsCount: number;
  onClose: () => void;
}

export const TermBriefModal: React.FC<TermBriefModalProps> = ({
  open,
  currency,
  schoolName,
  termLabel,
  feesCollected,
  arrears,
  attendanceRate,
  schoolMeanScore,
  missingMarksCount,
  unusualAlertsCount,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-[24px] overflow-hidden shadow-2xl border border-black/[0.06] animate-fade-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-[#F97316] to-[#C2410C] p-6 text-white flex items-start justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-white/85">
              <FileText className="w-3.5 h-3.5" />
              <span>{schoolName} Proprietor Brief</span>
            </div>
            <h3 className="text-[22px] font-semibold mt-1">
              {termLabel ?? 'Current Term'} Whole-School Snapshot
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close brief modal"
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-[13.5px] text-[#555555] leading-relaxed">
            Tuition collections stand at{' '}
            <strong className="text-[#171717] tabular-nums">
              <AnimatedMoney value={feesCollected} currency={currency} decimals={0} />
            </strong>{' '}
            with{' '}
            <strong className="text-[#DC2626] tabular-nums">
              <AnimatedMoney value={arrears} currency={currency} decimals={0} />
            </strong>{' '}
            in aged arrears. Academic teams have {missingMarksCount} classes pending final marks, and {unusualAlertsCount} unusual audit events are flagged for review.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-[#F7F7F7]">
              <div className="text-[11.5px] text-[#777777]">Attendance</div>
              <div className="text-[18px] font-semibold text-[#171717] tabular-nums mt-1">
                <AnimatedNumber value={attendanceRate} decimals={1} suffix="%" />
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#F7F7F7]">
              <div className="text-[11.5px] text-[#777777]">Mean Score</div>
              <div className="text-[18px] font-semibold text-[#171717] tabular-nums mt-1">
                <AnimatedNumber value={schoolMeanScore} decimals={1} suffix="%" />
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#FFF3EB]">
              <div className="text-[11.5px] text-[#C2410C]">Flagged Alerts</div>
              <div className="text-[18px] font-semibold text-[#171717] tabular-nums mt-1">
                <AnimatedNumber value={unusualAlertsCount} />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-full bg-[#191919] hover:bg-[#2A2A2A] text-white text-[13px] font-medium cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ─── 6. Delegate Approval / Away Schedule Modal ─── */
interface DelegateApprovalModalProps {
  open: boolean;
  targetItem: ApprovalRequest | null;
  delegates: { name: string; role: string }[];
  onClose: () => void;
  onConfirmAwayDelegation: (payload: {
    delegateName: string;
    delegateRole: string;
    startDate: string;
    endDate: string;
    scope: DelegationScope;
    reason: string;
  }) => void;
  onConfirmItemDelegation: (payload: {
    item: ApprovalRequest;
    delegateName: string;
    delegateRole: string;
    startDate: string;
    endDate: string;
    reason: string;
  }) => void;
}

export const DelegateApprovalModal: React.FC<DelegateApprovalModalProps> = ({
  open,
  targetItem,
  delegates,
  onClose,
  onConfirmAwayDelegation,
  onConfirmItemDelegation,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const defaultEndIso = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(defaultEndIso);
  const [scope, setScope] = useState<DelegationScope>('Routine & Medium Risk');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ dates?: string | undefined; reason?: string | undefined }>({});

  useEffect(() => {
    if (open) {
      setSelectedIdx(0);
      setStartDate(todayIso);
      setEndDate(defaultEndIso);
      setScope('Routine & Medium Risk');
      setReason('');
      setErrors({});
    }
  }, [open, targetItem]);

  if (!open) return null;

  const delegate = delegates[selectedIdx] ?? delegates[0];
  if (!delegate) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: typeof errors = {};
    if (!startDate || !endDate) {
      errs.dates = 'Select both start and return dates.';
    } else if (endDate < startDate) {
      errs.dates = 'End date must be on or after the start date.';
    }
    if (reason.trim().length < 5) {
      errs.reason = 'Provide an audit reason (at least 5 characters).';
    }
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    if (targetItem) {
      onConfirmItemDelegation({
        item: targetItem,
        delegateName: delegate.name,
        delegateRole: delegate.role,
        startDate,
        endDate,
        reason: reason.trim(),
      });
    } else {
      onConfirmAwayDelegation({
        delegateName: delegate.name,
        delegateRole: delegate.role,
        startDate,
        endDate,
        scope,
        reason: reason.trim(),
      });
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={targetItem ? 'Delegate Approval Item' : 'Delegate Approvals While Away'}
        className="w-full max-w-lg bg-white rounded-[24px] p-6 shadow-2xl border border-black/[0.06] animate-fade-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#FFF3EB] flex items-center justify-center text-[#FF6A1A]">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[16.5px] font-semibold text-[#171717]">
                {targetItem ? 'Delegate Specific Approval' : 'Delegate Approvals While Away'}
              </h3>
              <p className="text-[12px] text-[#777777]">
                Time-boxed authority transfer · Logged with dates & MFA attestation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close delegation modal"
            className="w-8 h-8 rounded-full bg-[#F4F4F4] hover:bg-[#EAEAEA] flex items-center justify-center text-[#444] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {targetItem && (
          <div className="mb-4 p-3.5 rounded-2xl bg-[#F8F8F8] border border-black/[0.05]">
            <div className="text-[13.5px] font-semibold text-[#171717]">{targetItem.title}</div>
            <div className="text-[12px] text-[#666666] mt-0.5">
              {targetItem.category} · {targetItem.requestedBy}
            </div>
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
              Authorized Delegate
            </label>
            <select
              aria-label="Select authorized delegate"
              value={selectedIdx}
              onChange={(e) => setSelectedIdx(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F7] border border-black/[0.06] text-[13.5px] font-medium text-[#171717] focus:outline-none focus:border-[#FF6A1A]"
            >
              {delegates.map((d, idx) => (
                <option key={d.name} value={idx}>
                  {d.name} — {d.role}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (errors.dates) setErrors((p) => ({ ...p, dates: undefined }));
                }}
                className={`w-full px-3.5 py-2 rounded-xl bg-[#F7F7F7] border text-[13px] tabular-nums focus:outline-none focus:bg-white ${
                  errors.dates ? 'border-[#DC2626]' : 'border-black/[0.06] focus:border-[#FF6A1A]'
                }`}
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
                End / Return Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  if (errors.dates) setErrors((p) => ({ ...p, dates: undefined }));
                }}
                className={`w-full px-3.5 py-2 rounded-xl bg-[#F7F7F7] border text-[13px] tabular-nums focus:outline-none focus:bg-white ${
                  errors.dates ? 'border-[#DC2626]' : 'border-black/[0.06] focus:border-[#FF6A1A]'
                }`}
              />
            </div>
          </div>
          <InlineFieldError message={errors.dates} />

          {!targetItem && (
            <div>
              <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
                Delegation Scope
              </label>
              <select
                aria-label="Delegation scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as DelegationScope)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F7] border border-black/[0.06] text-[13.5px] font-medium text-[#171717] focus:outline-none focus:border-[#FF6A1A]"
              >
                <option value="Routine & Medium Risk">Routine & Medium Risk</option>
                <option value="Finance & Refunds Only">Finance & Refunds Only</option>
                <option value="Academic & Leave Only">Academic & Leave Only</option>
                <option value="All Approvals">All Approvals (Board Authorized)</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
              Reason / Away Note (Logged)
            </label>
            <input
              type="text"
              placeholder={
                targetItem
                  ? 'e.g. Delegate for campus inspection review until Dec 23'
                  : 'e.g. Out of campus for Regional Board Summit'
              }
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (errors.reason) setErrors((p) => ({ ...p, reason: undefined }));
              }}
              className={`w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F7] border text-[13.5px] focus:outline-none focus:bg-white ${
                errors.reason ? 'border-[#DC2626]' : 'border-black/[0.06] focus:border-[#FF6A1A]'
              }`}
            />
            <InlineFieldError message={errors.reason} />
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full bg-[#F3F3F3] hover:bg-[#EAEAEA] text-[13px] font-medium text-[#333333] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#191919] hover:bg-[#2A2A2A] text-white text-[13px] font-semibold cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-[#FF6A1A]" />
              Confirm & Log (MFA)
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ─── 7. Executive KPI Drill-Down Modal (Daily Collection Trends & Attendance Outliers) ─── */
export type ExecutiveDrilldownFocus = 'collections' | 'attendance';

interface ExecutiveKpiDrilldownModalProps {
  focus: ExecutiveDrilldownFocus | null;
  onChangeFocus: (focus: ExecutiveDrilldownFocus) => void;
  onClose: () => void;
  currency: CurrencyCode;
  hideNumbers: boolean;
  timeframe: TimeframeOption;
  feesCollected: number;
  feesBilled: number;
  arrears: number;
  attendanceRate: number;
  enrolment: number;
  expenses: number;
  budget: number;
  onOpenFinance: () => void;
  onOpenAcademic: () => void;
  /** Live daily collections — replaces bundled preview data when provided. */
  dailyCollections?: DailyCollectionTrend[] | undefined;
  /** Live attendance outliers — replaces bundled preview data when provided. */
  attendanceOutliersData?: AttendanceOutlier[] | undefined;
  /** Configured school attendance target (%) from school settings. */
  attendanceTargetPct?: number | undefined;
}

export const ExecutiveKpiDrilldownModal: React.FC<ExecutiveKpiDrilldownModalProps> = ({
  focus,
  onChangeFocus,
  onClose,
  currency,
  hideNumbers,
  timeframe,
  feesCollected,
  feesBilled,
  arrears,
  attendanceRate,
  enrolment,
  expenses,
  budget,
  onOpenFinance,
  onOpenAcademic,
  dailyCollections,
  attendanceOutliersData,
  attendanceTargetPct,
}) => {
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(3);
  const [outlierFilter, setOutlierFilter] = useState<'All' | 'Student Cohort' | 'Faculty Dept'>('All');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && focus) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focus, onClose]);

  if (!focus) return null;

  const dailyTrends = dailyCollections ?? [];
  const outlierList = attendanceOutliersData ?? [];
  const benchmarkPct = attendanceTargetPct ?? outlierList[0]?.benchmarkRate ?? 95;

  const maxDaily = Math.max(
    ...dailyTrends.flatMap((d) => [d.collected, d.target]),
    1
  );
  const selectedDay = dailyTrends[selectedDayIdx] ?? dailyTrends[0]!;
  const dailyAvg = Math.round(
    dailyTrends.reduce((s, d) => s + d.collected, 0) /
      Math.max(1, dailyTrends.length)
  );
  const filteredOutliers = outlierList.filter(
    (o) => outlierFilter === 'All' || o.groupType === outlierFilter
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Executive KPI Drill-Down"
        className="w-full max-w-3xl bg-white rounded-[26px] overflow-hidden shadow-2xl border border-black/[0.06] animate-fade-slide-up max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-black/[0.06] flex flex-wrap items-center justify-between gap-3 bg-[#FAFAFA]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#FFF3EB] flex items-center justify-center text-[#FF6A1A] shrink-0">
              {focus === 'collections' ? (
                <TrendingUp className="w-4 h-4 stroke-[2]" />
              ) : (
                <CalendarCheck className="w-4 h-4 stroke-[2]" />
              )}
            </div>
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-semibold text-[#171717]">
                {focus === 'collections'
                  ? 'Daily Fee Collection Trends'
                  : 'Whole-School Attendance Outliers'}
              </h3>
              <p className="text-[11.5px] sm:text-[12px] text-[#777777]">
                Executive KPI Drill-Down · Scope: {timeframe} · Read-Only Oversight
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 max-w-full">
            <div className="flex items-center gap-1 p-1 bg-[#EAEAEA] rounded-full max-w-full overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => onChangeFocus('collections')}
                className={`px-3 sm:px-3.5 py-1.5 rounded-full text-[12px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  focus === 'collections'
                    ? 'bg-white text-[#171717] shadow-xs'
                    : 'text-[#555555] hover:text-[#171717]'
                }`}
              >
                Daily Collections
              </button>
              <button
                type="button"
                onClick={() => onChangeFocus('attendance')}
                className={`px-3 sm:px-3.5 py-1.5 rounded-full text-[12px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  focus === 'attendance'
                    ? 'bg-white text-[#171717] shadow-xs'
                    : 'text-[#555555] hover:text-[#171717]'
                }`}
              >
                Attendance Outliers ({outlierList.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close drill-down modal"
              className="w-8 h-8 rounded-full bg-[#EFEFEF] hover:bg-[#E2E2E2] flex items-center justify-center text-[#444444] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
          {focus === 'collections' ? (
            <>
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#F8F8F8] border border-black/[0.04]">
                  <div className="text-[11.5px] text-[#777777]">Collected ({timeframe})</div>
                  <div className="text-[18px] font-semibold text-[#171717] tabular-nums mt-1">
                    <AnimatedMoney value={feesCollected} currency={currency} decimals={0} hidden={hideNumbers} />
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F8F8F8] border border-black/[0.04]">
                  <div className="text-[11.5px] text-[#777777]">7-Day Daily Avg</div>
                  <div className="text-[18px] font-semibold text-[#3A8D6B] tabular-nums mt-1">
                    <AnimatedMoney value={dailyAvg} currency={currency} decimals={0} hidden={hideNumbers} />
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FEF2F2]/70 border border-[#DC2626]/15">
                  <div className="text-[11.5px] text-[#991B1B]">Aged Arrears</div>
                  <div className="text-[18px] font-semibold text-[#DC2626] tabular-nums mt-1">
                    <AnimatedMoney value={arrears} currency={currency} decimals={0} hidden={hideNumbers} />
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F8F8F8] border border-black/[0.04]">
                  <div className="text-[11.5px] text-[#777777]">Expenses vs Budget</div>
                  <div className="text-[16px] font-semibold text-[#171717] tabular-nums mt-1">
                    <AnimatedMoney value={expenses} currency={currency} decimals={0} hidden={hideNumbers} />
                    <span className="text-[11.5px] font-normal text-[#777777]">
                      {' '}
                      / <AnimatedMoney value={budget} currency={currency} decimals={0} hidden={hideNumbers} />
                    </span>
                  </div>
                </div>
              </div>

              {/* 7-Day Interactive Bar Chart */}
              {dailyTrends.length === 0 ? (
                <div className="p-5 rounded-2xl bg-[#FAFAFA] border border-black/[0.05] text-[13px] text-[#777777]">
                  No fee collections recorded for this period yet.
                </div>
              ) : (
              <div className="p-5 rounded-2xl bg-[#FAFAFA] border border-black/[0.05]">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <div className="text-[14.5px] font-semibold text-[#171717]">
                      7-Day Tuition Receipt Velocity vs Daily Target
                    </div>
                    <div className="text-[12px] text-[#777777]">
                      Hover or select any school day to inspect channel mix and receipt volume
                    </div>
                  </div>
                  <span className="text-[11.5px] font-medium text-[#666666] tabular-nums">
                    Billed pool: {formatMoney(feesBilled, currency, { decimals: 0, hidden: hideNumbers })}
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-1 sm:gap-3 items-end h-[165px] pt-5 pb-2 border-b border-black/[0.06]">
                  {dailyTrends.map((entry, idx) => {
                    const heightPct = Math.max(16, Math.round((entry.collected / maxDaily) * 100));
                    const targetPct = Math.round((entry.target / maxDaily) * 100);
                    const metTarget = entry.collected >= entry.target;
                    const active = selectedDayIdx === idx;

                    return (
                      <button
                        key={`${entry.day}-${entry.dateLabel}`}
                        type="button"
                        onClick={() => setSelectedDayIdx(idx)}
                        onMouseEnter={() => setSelectedDayIdx(idx)}
                        className="relative flex flex-col items-center justify-end h-full group cursor-pointer focus:outline-none"
                      >
                        <div
                          style={{ bottom: `${targetPct}%` }}
                          className="pointer-events-none absolute inset-x-0.5 sm:inset-x-1 border-t border-dashed border-black/25"
                          title={`Target: ${formatMoney(entry.target, currency, { decimals: 0, hidden: hideNumbers })}`}
                        />
                        <span
                          className={`text-[9.5px] sm:text-[10.5px] font-semibold tabular-nums mb-1 transition-opacity whitespace-nowrap ${
                            active ? 'text-[#FF6A1A] opacity-100' : 'text-[#777777] opacity-80'
                          }`}
                        >
                          {hideNumbers ? '••' : formatCompactMoney(entry.collected, currency)}
                        </span>
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={`w-full max-w-[38px] rounded-t-xl transition-all duration-300 ${
                            active
                              ? 'bg-gradient-to-t from-[#FF6A1A]/50 to-[#FF6A1A] ring-2 ring-[#FF6A1A]/25'
                              : metTarget
                              ? 'bg-[#1F1F1F]/85 hover:bg-[#1F1F1F]'
                              : 'bg-[#D4D4D4] hover:bg-[#BDBDBD]'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-7 gap-1 sm:gap-3 pt-2 text-center">
                  {dailyTrends.map((entry, idx) => (
                    <div
                      key={`${entry.day}-${entry.dateLabel}-lbl`}
                      className={`text-[10px] sm:text-[11px] leading-tight ${
                        selectedDayIdx === idx ? 'font-semibold text-[#171717]' : 'text-[#888888]'
                      }`}
                    >
                      <div>{entry.day}</div>
                      <div className="text-[9px] sm:text-[10px] opacity-80 truncate">{entry.dateLabel}</div>
                    </div>
                  ))}
                </div>

                {/* Selected Day Readout */}
                <div className="mt-4 pt-3.5 border-t border-black/[0.06] flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
                  <div>
                    <span className="font-semibold text-[#171717]">
                      {selectedDay.day}, {selectedDay.dateLabel}:
                    </span>{' '}
                    <span className="text-[#555555]">
                      {selectedDay.receipts} receipts · Top channel: {selectedDay.topChannel}
                    </span>
                  </div>
                  <div className="tabular-nums font-semibold">
                    <span
                      className={
                        selectedDay.collected >= selectedDay.target
                          ? 'text-[#3A8D6B]'
                          : 'text-[#DC2626]'
                      }
                    >
                      {selectedDay.collected >= selectedDay.target ? '+' : ''}
                      {formatMoney(selectedDay.collected - selectedDay.target, currency, {
                        decimals: 0,
                        hidden: hideNumbers,
                      })}{' '}
                      vs target
                    </span>
                  </div>
                </div>
              </div>
              )}
            </>
          ) : (
            <>
              {/* Attendance & Enrolment Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#F8F8F8] border border-black/[0.04]">
                  <div className="text-[11.5px] text-[#777777]">Whole-School Attendance</div>
                  <div className="text-[18px] font-semibold text-[#171717] tabular-nums mt-1">
                    <AnimatedNumber value={attendanceRate} decimals={1} suffix="%" />
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F8F8F8] border border-black/[0.04]">
                  <div className="text-[11.5px] text-[#777777]">Active Enrolment</div>
                  <div className="text-[18px] font-semibold text-[#171717] tabular-nums mt-1">
                    <AnimatedNumber value={enrolment} />
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FEF2F2]/70 border border-[#DC2626]/15">
                  <div className="text-[11.5px] text-[#991B1B]">Outliers Flagged</div>
                  <div className="text-[18px] font-semibold text-[#DC2626] tabular-nums mt-1">
                    <AnimatedNumber value={outlierList.length} suffix=" groups" />
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F2F7F4] border border-[#3A8D6B]/15">
                  <div className="text-[11.5px] text-[#1E563F]">School Benchmark</div>
                  <div className="text-[18px] font-semibold text-[#3A8D6B] tabular-nums mt-1">
                    <AnimatedNumber value={benchmarkPct} decimals={1} suffix="%" />
                  </div>
                </div>
              </div>

              {/* Filter Chips */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-1 bg-[#F4F4F4] rounded-full">
                  {(['All', 'Student Cohort', 'Faculty Dept'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setOutlierFilter(tab)}
                      className={`px-3 py-1 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
                        outlierFilter === tab
                          ? 'bg-white text-[#171717] shadow-xs'
                          : 'text-[#666666] hover:text-[#171717]'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
                <span className="text-[12px] text-[#777777]">
                  Cohorts &amp; departments below {benchmarkPct}% target threshold
                </span>
              </div>

              {/* Attendance Outliers Cards */}
              <div className="space-y-2.5">
                {filteredOutliers.map((outlier) => {
                  const variance = Math.round((outlier.attendanceRate - outlier.benchmarkRate) * 10) / 10;
                  return (
                    <div
                      key={outlier.id}
                      className={`p-4 rounded-2xl border ${
                        outlier.severity === 'High'
                          ? 'bg-[#FEF2F2]/65 border-[#DC2626]/20'
                          : 'bg-[#FFF8F3] border-[#FF6A1A]/20'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-[#555555] shrink-0" />
                          <span className="text-[14px] font-semibold text-[#171717]">
                            {outlier.groupName}
                          </span>
                          <span className="text-[11.5px] text-[#777777]">
                            · {outlier.groupType} · Lead: {outlier.lead}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5 tabular-nums">
                          <span
                            className={`text-[12px] font-semibold ${
                              outlier.severity === 'High' ? 'text-[#DC2626]' : 'text-[#C2410C]'
                            }`}
                          >
                            {outlier.attendanceRate.toFixed(1)}% ({variance}%)
                          </span>
                          <span className="text-[11.5px] text-[#666666]">
                            {outlier.flaggedCount} flagged
                          </span>
                        </div>
                      </div>

                      <div className="mt-2 h-1.5 rounded-full bg-black/[0.07] overflow-hidden">
                        <div
                          style={{ width: `${outlier.attendanceRate}%` }}
                          className={`h-full rounded-full ${
                            outlier.severity === 'High' ? 'bg-[#DC2626]' : 'bg-[#FF6A1A]'
                          }`}
                        />
                      </div>

                      <p className="mt-2 text-[12px] text-[#555555]">
                        <strong className="text-[#171717]">Observed Driver:</strong>{' '}
                        {outlier.primaryCause}
                      </p>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-black/[0.06] bg-[#FAFAFA] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              if (focus === 'collections') onOpenFinance();
              else onOpenAcademic();
            }}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#FF6A1A] hover:underline cursor-pointer"
          >
            <span>
              {focus === 'collections'
                ? 'Open Full Finance & Departmental Budgets'
                : 'Open Full Academic Cohort Overview'}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full bg-[#191919] hover:bg-[#2A2A2A] text-white text-[13px] font-medium cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

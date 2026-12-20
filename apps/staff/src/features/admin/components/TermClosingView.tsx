/* eslint-disable @typescript-eslint/ban-ts-comment -- verbatim reference port, see below */
// @ts-nocheck - verbatim port of reference admin UI (was compiled without strict mode)
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  DollarSign,
  FileCheck2,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import type {
  AcademicTerm,
  AttendanceCorrectionItem,
  AttendanceRegisterRow,
  FeeChangeRequest,
  MarkCorrectionRequest,
  MarksSubmission,
  SchoolClass,
  StudentRecord,
  TermClosingItem,
} from '../data/schoolData';

export type TermClosingNavTarget =
  | 'marks-approval'
  | 'corrections'
  | 'attendance'
  | 'report-cards'
  | 'broadsheets';

interface TermClosingViewProps {
  terms: AcademicTerm[];
  classes: SchoolClass[];
  marksSubmissions: MarksSubmission[];
  corrections: MarkCorrectionRequest[];
  registers: AttendanceRegisterRow[];
  attendanceCorrections: AttendanceCorrectionItem[];
  feeRequests: FeeChangeRequest[];
  students: StudentRecord[];
  publishedClasses: string[];
  openImportsCount?: number;
  termClosing: TermClosingItem[];
  onUpdateTermClosingItem: (
    id: string,
    status: TermClosingItem['status'],
    waiveReason?: string
  ) => void;
  onLockTerm: (termId: string, reason: string) => void;
  onRequestUnlockTerm: (termId: string, reason: string, unlockUntil: string) => void;
  onRemindTeacher: (sub: MarksSubmission) => void;
  onMarkRegisterVerified: (registerId: string) => void;
  onPublishAllClasses: () => void;
  onNavigateSubTab: (tab: TermClosingNavTarget) => void;
  onToast: (msg: string) => void;
}

interface ComputedGate {
  id: string;
  label: string;
  required: boolean;
  autoPass: boolean;
  effectiveStatus: 'Done' | 'Waived' | 'Blocked';
  summary: string;
  blockers: string[];
  waiveReason?: string;
  targetTab?: TermClosingNavTarget;
  targetLabel?: string;
}

export function TermClosingView({
  terms,
  classes,
  marksSubmissions,
  corrections,
  registers,
  attendanceCorrections,
  feeRequests,
  students,
  publishedClasses,
  openImportsCount,
  termClosing,
  onUpdateTermClosingItem,
  onLockTerm,
  onRequestUnlockTerm,
  onRemindTeacher,
  onMarkRegisterVerified,
  onPublishAllClasses,
  onNavigateSubTab,
  onToast,
}: TermClosingViewProps) {
  const defaultTermId = terms.find((t) => t.isCurrent)?.id ?? terms[0]?.id ?? '';
  const [selectedTermId, setSelectedTermId] = useState<string>(defaultTermId);
  const [waiveDrafts, setWaiveDrafts] = useState<Record<string, string>>({});
  const [lockReason, setLockReason] = useState(
    'All marks approved, attendance registers verified, and report cards signed off.'
  );
  const [confirmLockCheck, setConfirmLockCheck] = useState(false);
  const [unlockReason, setUnlockReason] = useState('');
  const [unlockUntil, setUnlockUntil] = useState('');

  const activeTerm = terms.find((t) => t.id === selectedTermId) ?? terms[0];

  // Live metrics from actual module state
  const unapprovedMarks = useMemo(
    () => marksSubmissions.filter((m) => m.status !== 'Approved'),
    [marksSubmissions]
  );
  const approvedMarksCount = marksSubmissions.length - unapprovedMarks.length;

  const pendingMarkCorrections = useMemo(
    () => corrections.filter((c) => c.status === 'Pending'),
    [corrections]
  );
  const pendingAttCorrections = useMemo(
    () => attendanceCorrections.filter((c) => c.status === 'Pending'),
    [attendanceCorrections]
  );
  const totalPendingCorrections = pendingMarkCorrections.length + pendingAttCorrections.length;

  const missingRegisters = useMemo(
    () => registers.filter((r) => r.status === 'Pending' && !r.verified),
    [registers]
  );
  const markedRegistersCount = registers.length - missingRegisters.length;

  const openFeeRequests = useMemo(
    () => feeRequests.filter((f) => f.status !== 'Implemented'),
    [feeRequests]
  );
  const billedStudentsCount = students.filter((s) => s.feeBilled > 0).length;
  const clearedStudentsCount = students.filter((s) => s.feeCleared).length;

  const unpublishedClasses = useMemo(
    () => classes.filter((c) => !publishedClasses.includes(c.name)),
    [classes, publishedClasses]
  );

  const resultsProcessed = useMemo(
    () => students.some((s) => s.termAverage > 0),
    [students]
  );

  // Build live-verified checklist gates synchronized with termClosing state (§14 all 8 gates)
  const gates: ComputedGate[] = useMemo(() => {
    const getStored = (id: string) => termClosing.find((t) => t.id === id);

    const resolveGateStatus = (
      id: string,
      autoPass: boolean
    ): { effectiveStatus: ComputedGate['effectiveStatus']; waiveReason?: string } => {
      const stored = getStored(id);
      if (autoPass || stored?.status === 'Done') {
        return { effectiveStatus: 'Done' };
      }
      if (stored?.status === 'Waived') {
        return { effectiveStatus: 'Waived', waiveReason: stored.waiveReason };
      }
      return { effectiveStatus: 'Blocked' };
    };

    const g1Auto = marksSubmissions.length > 0 && unapprovedMarks.length === 0;
    const g1 = resolveGateStatus('tc-1', g1Auto);

    const g2Auto = totalPendingCorrections === 0;
    const g2 = resolveGateStatus('tc-2', g2Auto);

    const g3Auto = resultsProcessed;
    const g3 = resolveGateStatus('tc-3', g3Auto);

    const g4Auto = classes.length > 0 && unpublishedClasses.length === 0;
    const g4 = resolveGateStatus('tc-4', g4Auto);

    const g5Auto = registers.length > 0 && missingRegisters.length === 0;
    const g5 = resolveGateStatus('tc-5', g5Auto);

    const storedFee = getStored('tc-6');
    const g6Auto = billedStudentsCount > 0 || storedFee?.status === 'Done';
    const g6 = resolveGateStatus('tc-6', g6Auto);

    const storedImports = getStored('tc-7');
    const effectiveImportsCount =
      typeof openImportsCount === 'number'
        ? openImportsCount
        : storedImports?.status === 'Done'
        ? 0
        : 1;
    const g7Auto = effectiveImportsCount === 0 || storedImports?.status === 'Done';
    const g7 = resolveGateStatus('tc-7', g7Auto);

    const storedNotice = getStored('tc-8');
    const g8Auto = storedNotice?.status === 'Done';
    const g8 = resolveGateStatus('tc-8', g8Auto);

    return [
      {
        id: 'tc-1',
        label: 'All Class & Subject Marks Approved',
        required: true,
        autoPass: g1Auto,
        effectiveStatus: g1.effectiveStatus,
        waiveReason: g1.waiveReason,
        summary: g1Auto
          ? `All ${marksSubmissions.length} subject mark sheets have been reviewed and approved.`
          : marksSubmissions.length === 0
          ? 'No subject mark sheets have been submitted for this term yet.'
          : `${unapprovedMarks.length} of ${marksSubmissions.length} subject submissions still require approval.`,
        blockers:
          marksSubmissions.length === 0
            ? ['No subject mark sheets submitted yet']
            : unapprovedMarks.map(
                (m) => `${m.className} · ${m.subject} (${m.status} — ${m.teacher})`
              ),
        targetTab: 'marks-approval',
        targetLabel: 'Review Marks Approval',
      },
      {
        id: 'tc-2',
        label: 'Mark & Attendance Corrections Resolved',
        required: true,
        autoPass: g2Auto,
        effectiveStatus: g2.effectiveStatus,
        waiveReason: g2.waiveReason,
        summary: g2Auto
          ? 'No pending post-submission mark or attendance corrections remain.'
          : `${pendingMarkCorrections.length} mark correction(s) and ${pendingAttCorrections.length} attendance correction(s) awaiting decision.`,
        blockers: [
          ...pendingMarkCorrections.map(
            (c) => `Mark Correction: ${c.studentName} (${c.className} ${c.subject})`
          ),
          ...pendingAttCorrections.map(
            (a) => `Attendance Edit: ${a.studentName} (${a.className} · ${a.date})`
          ),
        ],
        targetTab: 'corrections',
        targetLabel: 'Resolve Corrections',
      },
      {
        id: 'tc-3',
        label: 'Results Processed & Positions Ranked',
        required: true,
        autoPass: g3Auto,
        effectiveStatus: g3.effectiveStatus,
        waiveReason: g3.waiveReason,
        summary: g3Auto
          ? 'Subject totals, truncated averages, and standard competition (1,2,2,4) rankings calculated.'
          : 'Run results processing to compute term averages and class rankings.',
        blockers: g3Auto ? [] : ['Student term averages not yet computed'],
        targetTab: 'corrections',
        targetLabel: 'Open Results Processing',
      },
      {
        id: 'tc-4',
        label: 'Report Cards Previewed & Published by Class',
        required: true,
        autoPass: g4Auto,
        effectiveStatus: g4.effectiveStatus,
        waiveReason: g4.waiveReason,
        summary: g4Auto
          ? `All ${classes.length} classes have published ${activeTerm?.name ?? 'current term'} report cards.`
          : classes.length === 0
          ? 'No classes have been set up for report card publishing yet.'
          : `${publishedClasses.length} of ${classes.length} classes published (${unpublishedClasses.length} remaining).`,
        blockers:
          classes.length === 0
            ? ['No classes configured yet']
            : unpublishedClasses.map((c) => `${c.name} (${c.classTeacher}) — Not yet published`),
        targetTab: 'report-cards',
        targetLabel: 'Open Report Cards',
      },
      {
        id: 'tc-5',
        label: 'Attendance Registers Complete for Term',
        required: true,
        autoPass: g5Auto,
        effectiveStatus: g5.effectiveStatus,
        waiveReason: g5.waiveReason,
        summary: g5Auto
          ? `All ${registers.length} class attendance registers are marked and reconciled.`
          : registers.length === 0
          ? 'No class attendance registers recorded for this term yet.'
          : `${missingRegisters.length} class register(s) pending submission for today.`,
        blockers:
          registers.length === 0
            ? ['No attendance registers submitted yet']
            : missingRegisters.map((r) => `${r.className} (${r.teacher} — ${r.markedAt})`),
        targetTab: 'attendance',
        targetLabel: 'Open Attendance Registers',
      },
      {
        id: 'tc-6',
        label: 'Fees Billed for the Term (Bursar Ledger)',
        required: true,
        autoPass: g6Auto,
        effectiveStatus: g6.effectiveStatus,
        waiveReason: g6.waiveReason,
        summary:
          storedFee?.status === 'Done'
            ? `Bursar confirmed term fee postings across ${billedStudentsCount} billed students (${clearedStudentsCount} cleared).${
                openFeeRequests.length > 0
                  ? ` ${openFeeRequests.length} scholarship/change request still under Accountant review.`
                  : ''
              }`
            : 'Awaiting Bursar / Accountant confirmation that all term bills are posted.',
        blockers: openFeeRequests.map((f) => `Fee Request (${f.status}): ${f.title}`),
      },
      {
        id: 'tc-7',
        label: 'Open Excel Imports & Row Warnings Resolved',
        required: true,
        autoPass: g7Auto,
        effectiveStatus: g7.effectiveStatus,
        waiveReason: g7.waiveReason,
        summary: g7Auto
          ? 'No unresolved Excel import batches or unplaced transfer warnings remain.'
          : `${effectiveImportsCount} import batch / row warning awaiting final sign-off.`,
        blockers: g7Auto
          ? []
          : ['Recent student import batch contains unresolved row warnings (confirm or resolve).'],
      },
      {
        id: 'tc-8',
        label: 'Notices for Next Term Prepared (Optional)',
        required: false,
        autoPass: g8Auto,
        effectiveStatus: g8.effectiveStatus,
        waiveReason: g8.waiveReason,
        summary: g8Auto
          ? 'Next-term resumption and parent reminder notices prepared and queued.'
          : 'Optional: draft resumption notice ready for scheduling before term break.',
        blockers: [],
      },
    ];
  }, [
    activeTerm?.name,
    termClosing,
    unapprovedMarks,
    marksSubmissions.length,
    totalPendingCorrections,
    pendingMarkCorrections,
    pendingAttCorrections,
    resultsProcessed,
    missingRegisters,
    registers.length,
    openFeeRequests,
    billedStudentsCount,
    clearedStudentsCount,
    unpublishedClasses,
    classes.length,
    publishedClasses.length,
    openImportsCount,
  ]);

  const requiredGates = gates.filter((g) => g.required);
  const satisfiedCount = requiredGates.filter(
    (g) => g.effectiveStatus === 'Done' || g.effectiveStatus === 'Waived'
  ).length;
  const waivedCount = requiredGates.filter((g) => g.effectiveStatus === 'Waived').length;
  const blockedCount = requiredGates.filter((g) => g.effectiveStatus === 'Blocked').length;
  const readinessPct = Math.round((satisfiedCount / requiredGates.length) * 100);
  const canLockSelectedTerm =
    Boolean(activeTerm) &&
    !activeTerm.locked &&
    blockedCount === 0 &&
    confirmLockCheck &&
    lockReason.trim().length >= 5;

  const isUpcomingTerm =
    Boolean(activeTerm) && !activeTerm.isCurrent && !activeTerm.locked;

  return (
    <div className="space-y-4">
      {/* Top Term Closing Readiness Card */}
      <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 shadow-[0_1px_3px_rgba(15,23,42,0.02)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#F3F4F6]">
          <div className="flex items-start gap-3">
            <span
              className={`w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0 ${
                activeTerm?.locked
                  ? 'bg-[#ECFDF5] text-[#059669]'
                  : blockedCount === 0
                  ? 'bg-[#F1EFFD] text-[#5B3DF5]'
                  : 'bg-[#FEF3C7] text-[#B45309]'
              }`}
            >
              {activeTerm?.locked ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <ClipboardCheck className="w-5 h-5" />
              )}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[17px] font-semibold text-[#111827]">
                  Term Closing &amp; Lock Verification
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                    !activeTerm
                      ? 'bg-[#F4F5F8] text-[#6B7280]'
                      : activeTerm.locked
                      ? 'bg-[#ECFDF5] text-[#059669]'
                      : isUpcomingTerm
                      ? 'bg-[#EEF2FF] text-[#4F46E5]'
                      : blockedCount === 0
                      ? 'bg-[#ECFDF5] text-[#059669]'
                      : 'bg-[#FEF3C7] text-[#B45309]'
                  }`}
                >
                  {!activeTerm
                    ? 'No Active Term'
                    : activeTerm.locked
                    ? 'Locked & Archived'
                    : isUpcomingTerm
                    ? 'Upcoming Term'
                    : blockedCount === 0
                    ? 'Ready to Lock'
                    : `${blockedCount} Gate(s) Pending`}
                </span>
              </div>
              <p className="text-[12.5px] text-[#6B7280] mt-0.5">
                Verifies approved marks, resolved corrections, complete attendance registers, Bursar fee postings, and published report cards prior to freezing the term.
              </p>
            </div>
          </div>

          {/* Term Selector */}
          <div className="flex items-center gap-2 bg-[#F4F5F8] px-3.5 py-2 rounded-full shrink-0">
            <span className="text-[11.5px] font-medium text-[#6B7280]">Inspect Term:</span>
            <select
              aria-label="Select term for closing checklist"
              value={selectedTermId}
              onChange={(e) => setSelectedTermId(e.target.value)}
              className="bg-transparent text-[12.5px] font-semibold text-[#111827] focus:outline-none cursor-pointer"
            >
              {terms.length === 0 ? (
                <option value="">No academic terms configured</option>
              ) : (
                terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.year} · {t.name} ({t.locked ? 'Locked' : t.isCurrent ? 'Current' : 'Upcoming'})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Live Verification KPI Strip */}
        {activeTerm && !isUpcomingTerm && (
          <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-[16px] bg-[#F4F5F8]">
              <p className="text-[11px] font-medium text-[#6B7280]">Marks Approved</p>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-[22px] font-semibold text-[#111827] tabular-nums">
                  {activeTerm?.locked ? marksSubmissions.length : approvedMarksCount}/
                  {marksSubmissions.length}
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    marksSubmissions.length === 0
                      ? 'text-[#6B7280]'
                      : activeTerm?.locked || unapprovedMarks.length === 0
                      ? 'text-[#059669]'
                      : 'text-[#D97706]'
                  }`}
                >
                  {marksSubmissions.length === 0
                    ? 'None submitted'
                    : activeTerm?.locked || unapprovedMarks.length === 0
                    ? 'All Clear'
                    : `${unapprovedMarks.length} pending`}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-[16px] bg-[#F4F5F8]">
              <p className="text-[11px] font-medium text-[#6B7280]">Open Corrections</p>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-[22px] font-semibold text-[#111827] tabular-nums">
                  {activeTerm?.locked ? 0 : totalPendingCorrections}
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    activeTerm?.locked || totalPendingCorrections === 0
                      ? 'text-[#059669]'
                      : 'text-[#D97706]'
                  }`}
                >
                  {activeTerm?.locked || totalPendingCorrections === 0
                    ? 'Resolved'
                    : 'Needs review'}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-[16px] bg-[#F4F5F8]">
              <p className="text-[11px] font-medium text-[#6B7280]">Attendance Registers</p>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-[22px] font-semibold text-[#111827] tabular-nums">
                  {activeTerm?.locked ? registers.length : markedRegistersCount}/{registers.length}
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    registers.length === 0
                      ? 'text-[#6B7280]'
                      : activeTerm?.locked || missingRegisters.length === 0
                      ? 'text-[#059669]'
                      : 'text-[#E11D48]'
                  }`}
                >
                  {registers.length === 0
                    ? 'Not started'
                    : activeTerm?.locked || missingRegisters.length === 0
                    ? 'Complete'
                    : `${missingRegisters.length} missing`}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-[16px] bg-[#F4F5F8]">
              <p className="text-[11px] font-medium text-[#6B7280]">Fee Ledger (Read-Only)</p>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-[22px] font-semibold text-[#111827] tabular-nums">
                  {billedStudentsCount}/{students.length}
                </span>
                <span
                  className={`text-[11px] font-medium inline-flex items-center gap-0.5 ${
                    billedStudentsCount > 0 ? 'text-[#059669]' : 'text-[#6B7280]'
                  }`}
                >
                  <DollarSign className="w-3 h-3" />
                  {billedStudentsCount > 0 ? 'Bursar Posted' : 'Not billed yet'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Progress Bar */}
        {activeTerm && !activeTerm.locked && !isUpcomingTerm && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-[12px] mb-1.5">
              <span className="font-medium text-[#374151]">
                Closing Readiness: <strong className="tabular-nums">{satisfiedCount}</strong> of{' '}
                <strong className="tabular-nums">{requiredGates.length}</strong> required gates satisfied
                {waivedCount > 0 ? ` (${waivedCount} waived with reason)` : ''}
              </span>
              <span className="font-semibold text-[#5B3DF5] tabular-nums">{readinessPct}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[#ECEEF2] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  readinessPct === 100 ? 'bg-[#059669]' : 'bg-[#6C47FF]'
                }`}
                style={{ width: `${readinessPct}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Upcoming / Empty / Locked / Active Checklist */}
      {!activeTerm ? (
        <section className="bg-white rounded-[22px] p-8 border border-[#E8EAF0]/90 text-center">
          <ClipboardCheck className="w-8 h-8 text-[#9CA3AF] mx-auto" />
          <h3 className="mt-2.5 text-[16px] font-semibold text-[#111827]">
            No Academic Term Configured Yet
          </h3>
          <p className="mt-1 text-[12.5px] text-[#6B7280] max-w-md mx-auto">
            Create an academic year and term under Years &amp; Classes before verifying closing readiness gates or locking a term.
          </p>
        </section>
      ) : isUpcomingTerm ? (
        <section className="bg-white rounded-[22px] p-8 border border-[#E8EAF0]/90 text-center">
          <Lock className="w-8 h-8 text-[#4F46E5] mx-auto" />
          <h3 className="mt-2.5 text-[16px] font-semibold text-[#111827]">
            {activeTerm?.name} Has Not Started Yet
          </h3>
          <p className="mt-1 text-[12.5px] text-[#6B7280] max-w-md mx-auto">
            This term runs from {activeTerm?.startDate} to {activeTerm?.endDate}. Closing verification becomes active once the term is current.
          </p>
          <button
            type="button"
            onClick={() => setSelectedTermId(defaultTermId)}
            className="mt-4 px-4 py-2 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium cursor-pointer"
          >
            Return to Current Term
          </button>
        </section>
      ) : activeTerm?.locked ? (
        /* Locked Term Banner + Audited Unlock Request */
        <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#A7F3D0] space-y-5">
          <div className="p-4 rounded-[16px] bg-[#ECFDF5] border border-[#A7F3D0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-[15px] font-semibold text-[#065F46]">
                  {activeTerm.year} · {activeTerm.name} is Locked &amp; Read-Only
                </h3>
                <p className="text-[12.5px] text-[#047857] mt-0.5">
                  All marks, attendance registers, broadsheets, and published report cards are frozen. Post-lock edits require an audited Owner-authorized unlock.
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-white text-[#059669] text-[12px] font-semibold border border-[#A7F3D0] shrink-0">
              Archive Protected
            </span>
          </div>

          {/* Unlock Workflow (Requires Owner Approval + Recorded Reason) */}
          <div className="p-4 rounded-[16px] bg-[#F4F5F8] border border-[#E8EAF0] space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#B45309]" />
              <h4 className="text-[13.5px] font-semibold text-[#111827]">
                Request Term Unlock (Owner Authorization Required)
              </h4>
            </div>
            <p className="text-[12px] text-[#6B7280]">
              Headteacher role guardrail: Unlocking a closed academic term requires recording a reason below and obtaining the School Owner&apos;s approval.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-medium text-[#4B5563] mb-1">
                  Unlock Reason (Mandatory)
                </label>
                <input
                  type="text"
                  value={unlockReason}
                  onChange={(e) => setUnlockReason(e.target.value)}
                  placeholder="Enter reason for unlocking this term (e.g. Exam script re-mark appeal)..."
                  className="w-full px-3.5 py-2 rounded-full bg-white border border-[#E2E4EC] text-[12.5px]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-[#4B5563] mb-1">
                  Requested Unlock End Time
                </label>
                <input
                  type="datetime-local"
                  value={unlockUntil}
                  onChange={(e) => setUnlockUntil(e.target.value)}
                  className="w-full px-3 py-2 rounded-full bg-white border border-[#E2E4EC] text-[12px] tabular-nums"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (unlockReason.trim().length < 8) {
                    onToast('Provide a detailed unlock reason (at least 8 characters).');
                    return;
                  }
                  if (!unlockUntil) {
                    onToast('Select a requested unlock end date & time.');
                    return;
                  }
                  onRequestUnlockTerm(activeTerm.id, unlockReason.trim(), unlockUntil);
                  setUnlockReason('');
                }}
                className="sm:col-span-3 px-4 py-2 rounded-full bg-[#0D0C22] hover:bg-[#1E1C3A] text-white text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Unlock className="w-3.5 h-3.5" />
                Submit Unlock Request
              </button>
            </div>
          </div>
        </section>
      ) : (
        /* Live Verification Checklist Gates + Lock Action */
        <>
          <section className="space-y-3">
            {gates.map((gate) => {
              const isVerified = gate.effectiveStatus === 'Done';
              const isWaived = gate.effectiveStatus === 'Waived';
              return (
                <div
                  key={gate.id}
                  className={`bg-white rounded-[22px] p-5 border transition-colors ${
                    isVerified
                      ? 'border-[#A7F3D0]'
                      : isWaived
                      ? 'border-[#FDE68A]'
                      : 'border-[#E8EAF0]/90'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-2 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isVerified ? (
                          <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                        ) : (
                          <AlertTriangle
                            className={`w-4 h-4 ${
                              isWaived ? 'text-[#D97706]' : 'text-[#E11D48]'
                            }`}
                          />
                        )}
                        <h3 className="text-[14.5px] font-semibold text-[#111827]">{gate.label}</h3>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                            isVerified
                              ? 'bg-[#ECFDF5] text-[#059669]'
                              : isWaived
                              ? 'bg-[#FEF3C7] text-[#B45309]'
                              : !gate.required
                              ? 'bg-[#EEF2FF] text-[#4F46E5]'
                              : 'bg-[#FFF1F2] text-[#E11D48]'
                          }`}
                        >
                          {isVerified
                            ? 'Verified'
                            : isWaived
                            ? 'Waived'
                            : !gate.required
                            ? 'Optional'
                            : 'Action Required'}
                        </span>
                      </div>

                      <p className="text-[12.5px] text-[#4B5563]">
                        {gate.summary}
                        {gate.waiveReason ? (
                          <span className="block mt-1 text-[#B45309] font-medium">
                            Recorded waiver: &ldquo;{gate.waiveReason}&rdquo;
                          </span>
                        ) : null}
                      </p>

                      {/* Live Blockers Breakdown */}
                      {gate.blockers.length > 0 && (
                        <div className="pt-1 flex flex-wrap gap-1.5">
                          {gate.blockers.map((b, idx) => (
                            <span
                              key={idx}
                              className="px-2.5 py-1 rounded-[10px] bg-[#F4F5F8] text-[11.5px] text-[#374151]"
                            >
                              {b}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Gate Actions */}
                    <div className="flex flex-col sm:items-end gap-2 shrink-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {gate.targetTab && (
                          <button
                            type="button"
                            onClick={() => onNavigateSubTab(gate.targetTab!)}
                            className="px-3.5 py-1.5 rounded-full bg-[#F1EFFD] hover:bg-[#E5E0FC] text-[#5B3DF5] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            {gate.targetLabel}
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {gate.id === 'tc-1' && unapprovedMarks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              unapprovedMarks.forEach((m) => onRemindTeacher(m));
                            }}
                            className="px-3 py-1.5 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[#111827] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <BellRing className="w-3.5 h-3.5" />
                            Remind All Pending ({unapprovedMarks.length})
                          </button>
                        )}

                        {gate.id === 'tc-4' && unpublishedClasses.length > 0 && (
                          <button
                            type="button"
                            onClick={onPublishAllClasses}
                            className="px-3.5 py-1.5 rounded-full bg-[#0D0C22] hover:bg-[#1E1C3A] text-white text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            Publish Remaining ({unpublishedClasses.length})
                          </button>
                        )}

                        {gate.id === 'tc-5' && missingRegisters.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              missingRegisters.forEach((r) => onMarkRegisterVerified(r.id));
                            }}
                            className="px-3 py-1.5 rounded-full bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] text-[12px] font-medium cursor-pointer"
                          >
                            Confirm Offline Registers Received
                          </button>
                        )}

                        {gate.id === 'tc-6' && gate.effectiveStatus !== 'Done' && (
                          <button
                            type="button"
                            onClick={() => onUpdateTermClosingItem('tc-6', 'Done')}
                            className="px-3 py-1.5 rounded-full bg-[#ECFDF5] text-[#059669] text-[12px] font-medium cursor-pointer"
                          >
                            Confirm Bursar Posting
                          </button>
                        )}

                        {gate.id === 'tc-7' && gate.effectiveStatus !== 'Done' && (
                          <button
                            type="button"
                            onClick={() => onUpdateTermClosingItem('tc-7', 'Done')}
                            className="px-3 py-1.5 rounded-full bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] text-[12px] font-medium cursor-pointer"
                          >
                            Mark Imports Resolved
                          </button>
                        )}

                        {gate.id === 'tc-8' && gate.effectiveStatus !== 'Done' && (
                          <button
                            type="button"
                            onClick={() => onUpdateTermClosingItem('tc-8', 'Done')}
                            className="px-3 py-1.5 rounded-full bg-[#EEF2FF] hover:bg-[#E0E7FF] text-[#4F46E5] text-[12px] font-medium cursor-pointer"
                          >
                            Mark Notices Prepared
                          </button>
                        )}

                        {isWaived && (
                          <button
                            type="button"
                            onClick={() => onUpdateTermClosingItem(gate.id, 'Not Done')}
                            className="px-3 py-1.5 rounded-full bg-[#F4F5F8] text-[#4B5563] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Reopen Check
                          </button>
                        )}
                      </div>

                      {/* Audited Waive Form (only when required and blocked and not auto-passing) */}
                      {gate.required && !isVerified && !isWaived && (
                        <div className="flex items-center gap-1.5 pt-1">
                          <input
                            type="text"
                            value={waiveDrafts[gate.id] ?? ''}
                            onChange={(e) =>
                              setWaiveDrafts((prev) => ({ ...prev, [gate.id]: e.target.value }))
                            }
                            placeholder="Recorded waive reason..."
                            className="px-3 py-1.5 rounded-full bg-[#F4F5F8] text-[12px] w-48 focus:outline-none focus:ring-2 focus:ring-[#6C47FF]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const reason = (waiveDrafts[gate.id] ?? '').trim();
                              if (reason.length < 6) {
                                onToast('Enter a clear recorded reason (6+ chars) to waive this gate.');
                                return;
                              }
                              onUpdateTermClosingItem(gate.id, 'Waived', reason);
                            }}
                            className="px-3 py-1.5 rounded-full bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#B45309] text-[12px] font-medium cursor-pointer"
                          >
                            Waive Gate
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Final Term Lock Sign-Off Panel */}
          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-semibold text-[#111827]">
                  Final Sign-Off &amp; Lock {activeTerm?.name}
                </h3>
                <p className="text-[12px] text-[#6B7280] mt-0.5">
                  Locking freezes marks, attendance registers, and published reports for the term. Any waivers remain permanently visible in the Audit Log.
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-[12px] font-medium ${
                  blockedCount === 0
                    ? 'bg-[#ECFDF5] text-[#059669]'
                    : 'bg-[#FFF1F2] text-[#E11D48]'
                }`}
              >
                {blockedCount === 0
                  ? 'All Gates Satisfied'
                  : `${blockedCount} Required Gate(s) Still Blocked`}
              </span>
            </div>

            <div>
              <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                Closing Sign-Off Note (Recorded in Audit Log)
              </label>
              <input
                type="text"
                value={lockReason}
                onChange={(e) => setLockReason(e.target.value)}
                className="w-full px-3.5 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] focus:outline-none focus:ring-2 focus:ring-[#6C47FF]"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-[12.5px] text-[#374151] cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmLockCheck}
                  onChange={(e) => setConfirmLockCheck(e.target.checked)}
                />
                <span>
                  I confirm all term checks are complete and understand unlocking later requires Owner approval.
                </span>
              </label>

              <button
                type="button"
                disabled={!canLockSelectedTerm}
                onClick={() => {
                  if (!activeTerm) return;
                  onLockTerm(activeTerm.id, lockReason.trim());
                  setConfirmLockCheck(false);
                }}
                className={`px-5 py-2.5 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 shrink-0 ${
                  canLockSelectedTerm
                    ? 'bg-[#0D0C22] hover:bg-[#1E1C3A] text-white cursor-pointer'
                    : 'bg-[#EAECEF] text-[#9CA3AF] cursor-not-allowed'
                }`}
              >
                <Lock className="w-4 h-4" />
                Lock {activeTerm?.name}
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

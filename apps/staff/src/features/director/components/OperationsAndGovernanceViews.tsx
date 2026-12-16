import React, { useState } from 'react';
import {
  Briefcase,
  GraduationCap,
  AlertTriangle,
  Check,
  X,
  ShieldCheck,
  Lock,
  Search,
  FileSpreadsheet,
  Download,
  Calendar,
  Megaphone,
  Send,
  CheckCircle2,
  UserCheck,
  RotateCcw,
} from 'lucide-react';
import type {
  AcademicProgramOverview,
  ApprovalCategory,
  ApprovalDelegation,
  ApprovalRequest,
  AuditCategory,
  AuditLogEntry,
  CurrencyCode,
  DelegationLogEntry,
  ExportLogRecord,
  LeaveRequestItem,
  ReadyReport,
  SchoolNotice,
  StaffMemberOverview} from '../types/school';
import {
  formatMoney,
} from '../types/school';
import { InlineFieldError } from './ErrorStateBanner';
import { AnimatedMoney, AnimatedNumber } from './AnimatedNumber';

/* ─── 1. Operations View: Faculty Overview + Curriculum & Exam Readiness ─── */
interface OperationsViewProps {
  staff: StaffMemberOverview[];
  leaveRequests: LeaveRequestItem[];
  academicPrograms: AcademicProgramOverview[];
  currency: CurrencyCode;
  hideNumbers: boolean;
  onDecideLeave: (leaveId: string, decision: 'Approved' | 'Declined') => void;
  onApproveModeration: (program: AcademicProgramOverview) => void;
}

export const OperationsView: React.FC<OperationsViewProps> = ({
  staff,
  leaveRequests,
  academicPrograms,
  currency,
  hideNumbers,
  onDecideLeave,
  onApproveModeration,
}) => {
  const [section, setSection] = useState<'staff' | 'curriculum'>('staff');

  const avgSyllabusPct =
    Math.round(
      (academicPrograms.reduce((s, p) => s + p.syllabusCoveragePct, 0) /
        Math.max(1, academicPrograms.length)) *
        10
    ) / 10;
  const totalGrantAllocation = academicPrograms.reduce((s, p) => s + p.grantAllocation, 0);
  const pendingModeration = academicPrograms.filter(
    (p) => p.moderationStatus === 'Pending Sign-Off'
  );
  const avgPassBenchmark =
    Math.round(
      (academicPrograms.reduce((s, p) => s + p.passBenchmarkPct, 0) /
        Math.max(1, academicPrograms.length)) *
        10
    ) / 10;
  const verifiedCount = academicPrograms.filter((p) => p.moderationStatus === 'Verified').length;

  const headcount = staff.length;
  const presentCount = staff.filter((s) => s.attendanceToday === 'Present').length;
  const onLeaveCount = staff.filter((s) => s.attendanceToday === 'On Leave').length;
  const absentCount = staff.filter((s) => s.attendanceToday === 'Absent').length;
  const monthlyPayroll = staff.reduce((s, m) => s + m.monthlyPayroll, 0);
  const appraisalCompleted = staff.filter((s) => s.appraisalStatus === 'Completed').length;
  const appraisalInReview = staff.filter((s) => s.appraisalStatus === 'In Review').length;
  const appraisalOverdue = staff.filter((s) => s.appraisalStatus === 'Overdue').length;
  const appraisalPct =
    headcount > 0 ? Math.round((appraisalCompleted / headcount) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EAEAEA] rounded-full max-w-full overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSection('staff')}
            className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              section === 'staff'
                ? 'bg-white text-[#171717] shadow-xs'
                : 'text-[#555555] hover:text-[#171717]'
            }`}
          >
            Staff Overview ({headcount})
          </button>
          <button
            type="button"
            onClick={() => setSection('curriculum')}
            className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              section === 'curriculum'
                ? 'bg-white text-[#171717] shadow-xs'
                : 'text-[#555555] hover:text-[#171717]'
            }`}
          >
            Curriculum & Exam Readiness
          </button>
        </div>

        <span className="text-[12px] text-[#777777]">
          Whole-school oversight · Direct HR & department pacing edits restricted to Academic Dean & leads
        </span>
      </div>

      {section === 'staff' ? (
        <div className="space-y-4">
          {/* Staff KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-[22px] p-5 border border-black/[0.03]">
              <div className="text-[12.5px] text-[#777777]">Headcount & Attendance</div>
              <div className="mt-2 text-[28px] font-medium text-[#171717] tabular-nums">
                {headcount} staff
              </div>
              <div className="mt-1 text-[12px] text-[#3A8D6B] font-medium">
                {presentCount} present · {onLeaveCount} on leave · {absentCount} absent
              </div>
            </div>

            <div className="bg-white rounded-[22px] p-5 border border-black/[0.03]">
              <div className="text-[12.5px] text-[#777777]">Monthly Payroll Total</div>
              <div className="mt-2 text-[28px] font-medium text-[#171717] tabular-nums">
                <AnimatedMoney value={monthlyPayroll} currency={currency} decimals={0} hidden={hideNumbers} />
              </div>
              <div className="mt-1 text-[12px] text-[#666666]">Sum of active monthly salaries</div>
            </div>

            <div className="bg-white rounded-[22px] p-5 border border-black/[0.03]">
              <div className="text-[12.5px] text-[#777777]">Appraisal Status</div>
              <div className="mt-2 text-[28px] font-medium text-[#171717] tabular-nums">
                <AnimatedNumber value={appraisalPct} suffix="%" />
              </div>
              <div className="mt-1 text-[12px] text-[#D97706] font-medium">
                {appraisalCompleted} completed · {appraisalInReview} review · {appraisalOverdue} overdue
              </div>
            </div>

            <div className="bg-[#161616] text-white rounded-[22px] p-5">
              <div className="text-[12.5px] text-white/65">Contracts Expiring (30d)</div>
              <div className="mt-2 text-[28px] font-medium text-[#FF8C4C] tabular-nums">
                <AnimatedNumber value={staff.filter((s) => s.expiringSoon).length} />
              </div>
              <div className="mt-1 text-[12px] text-white/75">
                Flagged for Principal & HR renewal review
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Staff Directory Table */}
            <section className="lg:col-span-8 bg-white rounded-[24px] p-6 border border-black/[0.03]">
              <div className="flex items-center gap-2.5 mb-4">
                <Briefcase className="w-4 h-4 text-[#FF6A1A]" />
                <h3 className="text-[16px] font-semibold text-[#171717]">
                  Key Faculty & Leadership Status
                </h3>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-black/[0.06] text-[12px] font-medium text-[#777777]">
                      <th className="py-2.5 pr-3">Staff Member</th>
                      <th className="py-2.5 px-3">Today</th>
                      <th className="py-2.5 px-3">Appraisal</th>
                      <th className="py-2.5 px-3">Contract Expiry</th>
                      <th className="py-2.5 pl-3 text-right">Monthly Pay</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.05] text-[13px]">
                    {staff.map((m) => (
                      <tr key={m.id} className="hover:bg-[#FAFAFA]">
                        <td className="py-3 pr-3">
                          <div className="font-medium text-[#171717]">{m.name}</div>
                          <div className="text-[11.5px] text-[#777777]">
                            {m.role} · {m.department}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`text-[12px] font-semibold ${
                              m.attendanceToday === 'Present'
                                ? 'text-[#3A8D6B]'
                                : 'text-[#D97706]'
                            }`}
                          >
                            {m.attendanceToday}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`text-[12px] font-medium ${
                              m.appraisalStatus === 'Overdue'
                                ? 'text-[#DC2626]'
                                : m.appraisalStatus === 'In Review'
                                ? 'text-[#D97706]'
                                : 'text-[#333333]'
                            }`}
                          >
                            {m.appraisalStatus}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`text-[12.5px] ${
                              m.expiringSoon ? 'text-[#DC2626] font-semibold' : 'text-[#555555]'
                            }`}
                          >
                            {m.contractExpiry}
                            {m.expiringSoon ? ' (Expiring)' : ''}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right font-semibold tabular-nums text-[#171717]">
                          {formatMoney(m.monthlyPayroll, currency, {
                            decimals: 0,
                            hidden: hideNumbers,
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Leave Requests */}
            <section className="lg:col-span-4 bg-white rounded-[24px] p-6 border border-black/[0.03]">
              <h3 className="text-[15.5px] font-semibold text-[#171717] mb-3.5">
                Leave & Absence Oversight
              </h3>
              <div className="space-y-3">
                {leaveRequests.map((lv) => (
                  <div
                    key={lv.id}
                    className="p-3.5 rounded-2xl bg-[#F8F8F8] border border-black/[0.04]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold text-[#171717]">
                        {lv.staffName}
                      </span>
                      <span className="text-[11.5px] text-[#777777]">{lv.dates}</span>
                    </div>
                    <p className="text-[12px] text-[#666666] mt-1">
                      {lv.department} · {lv.reason}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between">
                      <span
                        className={`text-[12px] font-semibold ${
                          lv.status === 'Approved'
                            ? 'text-[#3A8D6B]'
                            : lv.status === 'Declined'
                            ? 'text-[#DC2626]'
                            : 'text-[#C2410C]'
                        }`}
                      >
                        {lv.status}
                      </span>
                      {lv.status === 'Pending' && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onDecideLeave(lv.id, 'Approved')}
                            className="px-2.5 py-1 rounded-full bg-[#191919] text-white text-[11.5px] font-medium cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => onDecideLeave(lv.id, 'Declined')}
                            className="px-2.5 py-1 rounded-full bg-white border border-black/[0.08] text-[11.5px] font-medium text-[#DC2626] cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      ) : (
        /* Curriculum & Exam Readiness Oversight */
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-[22px] p-5 border border-black/[0.03]">
              <div className="text-[12.5px] text-[#777777]">Avg Syllabus Coverage</div>
              <div className="mt-2 text-[28px] font-medium text-[#171717] tabular-nums">
                <AnimatedNumber value={avgSyllabusPct} decimals={1} suffix="%" />
              </div>
              <div className="mt-1 text-[12px] text-[#3A8D6B] font-medium">
                Across {academicPrograms.length} academic divisions
              </div>
            </div>

            <div className="bg-white rounded-[22px] p-5 border border-black/[0.03]">
              <div className="text-[12.5px] text-[#777777]">Curriculum & STEM Grants</div>
              <div className="mt-2 text-[28px] font-medium text-[#171717] tabular-nums">
                <AnimatedMoney value={totalGrantAllocation} currency={currency} decimals={0} hidden={hideNumbers} />
              </div>
              <div className="mt-1 text-[12px] text-[#666666]">Term 1 departmental allocation</div>
            </div>

            <div className="bg-white rounded-[22px] p-5 border border-black/[0.03]">
              <div className="text-[12.5px] text-[#777777]">Exam Pass Benchmark</div>
              <div className="mt-2 text-[28px] font-medium text-[#3A8D6B] tabular-nums">
                <AnimatedNumber value={avgPassBenchmark} decimals={1} suffix="%" />
              </div>
              <div className="mt-1 text-[12px] text-[#666666]">
                {verifiedCount} of {academicPrograms.length} divisions verified
              </div>
            </div>

            <div className="bg-[#161616] text-white rounded-[22px] p-5">
              <div className="text-[12.5px] text-white/65">Moderation Sign-Offs</div>
              <div className="mt-2 text-[28px] font-medium text-[#FF8C4C] tabular-nums">
                <AnimatedNumber value={pendingModeration.length} suffix=" pending" />
              </div>
              <div className="mt-1 text-[12px] text-white/75">
                Director & Dean verification queue
              </div>
            </div>
          </div>

          <section className="bg-white rounded-[24px] p-6 border border-black/[0.03]">
            <div className="flex items-center gap-2.5 mb-4">
              <GraduationCap className="w-4 h-4 text-[#FF6A1A]" />
              <h3 className="text-[16px] font-semibold text-[#171717]">
                Department Curriculum Pacing, Exam Moderation & Director Sign-Off
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.06] text-[12px] font-medium text-[#777777]">
                    <th className="py-2.5 pr-3">Division & Department Head</th>
                    <th className="py-2.5 px-3 text-right">Syllabus Pacing</th>
                    <th className="py-2.5 px-3 text-right">Target</th>
                    <th className="py-2.5 px-3 text-right">Pass Benchmark</th>
                    <th className="py-2.5 px-3 text-right">Term Grant</th>
                    <th className="py-2.5 pl-3 text-right">Director Oversight</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] text-[13px]">
                  {academicPrograms.map((prog) => {
                    const behindTarget = prog.syllabusCoveragePct < prog.moderationTargetPct;
                    return (
                      <tr key={prog.id} className="hover:bg-[#FAFAFA]">
                        <td className="py-3 pr-3">
                          <div className="font-medium text-[#171717]">{prog.divisionName}</div>
                          <div className="text-[11.5px] text-[#777777]">
                            {prog.code} · {prog.departmentHead} · {prog.flaggedGap}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-semibold">
                          <span className={behindTarget ? 'text-[#D97706]' : 'text-[#171717]'}>
                            {prog.syllabusCoveragePct}%
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#666666]">
                          {prog.moderationTargetPct}%
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-medium text-[#171717]">
                          {prog.passBenchmarkPct}%
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-medium text-[#171717]">
                          {formatMoney(prog.grantAllocation, currency, {
                            decimals: 0,
                            hidden: hideNumbers,
                          })}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          {prog.moderationStatus === 'Pending Sign-Off' ? (
                            <button
                              type="button"
                              onClick={() => onApproveModeration(prog)}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#191919] hover:bg-[#2E2E2E] text-white text-[11.5px] font-medium cursor-pointer"
                            >
                              <ShieldCheck className="w-3 h-3 text-[#FF6A1A]" />
                              Sign Off (MFA)
                            </button>
                          ) : prog.moderationStatus === 'Verified' ? (
                            <span className="text-[12px] text-[#3A8D6B] font-semibold">
                              Verified
                            </span>
                          ) : (
                            <span className="text-[12px] text-[#D97706] font-semibold">
                              Follow-Up Active
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

/* ─── 2. Approval Inbox with Delegation & Delegation Log ─── */
interface ApprovalsQueueViewProps {
  approvals: ApprovalRequest[];
  delegations: ApprovalDelegation[];
  delegationLogs: DelegationLogEntry[];
  currency: CurrencyCode;
  hideNumbers: boolean;
  onApprove: (req: ApprovalRequest) => void;
  onDecline: (req: ApprovalRequest) => void;
  onOpenDelegateAway: () => void;
  onDelegateItem: (req: ApprovalRequest) => void;
  onReclaimDelegatedItem: (req: ApprovalRequest) => void;
  onRevokeDelegation: (delegationId: string) => void;
}

export const ApprovalsQueueView: React.FC<ApprovalsQueueViewProps> = ({
  approvals,
  delegations,
  delegationLogs,
  currency,
  hideNumbers,
  onApprove,
  onDecline,
  onOpenDelegateAway,
  onDelegateItem,
  onReclaimDelegatedItem,
  onRevokeDelegation,
}) => {
  const [inboxTab, setInboxTab] = useState<'inbox' | 'delegationLog'>('inbox');
  const [statusFilter, setStatusFilter] = useState<'Pending' | 'Delegated' | 'All' | 'Approved' | 'Declined'>('Pending');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ApprovalCategory>('All');

  const activeDelegations = delegations.filter(
    (d) => d.status === 'Active' || d.status === 'Scheduled'
  );

  const filtered = approvals.filter((item) => {
    if (statusFilter === 'Delegated') {
      if (item.status !== 'Pending' || !item.delegatedTo) return false;
    } else if (statusFilter !== 'All' && item.status !== statusFilter) {
      return false;
    }
    if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
    return true;
  });

  const delegatedCount = approvals.filter((a) => a.status === 'Pending' && Boolean(a.delegatedTo)).length;

  return (
    <div className="space-y-4">
      {/* Active / Scheduled Away Delegation Banner */}
      {activeDelegations.length > 0 && (
        <section className="rounded-[22px] bg-[#FFF8F3] border border-[#FF6A1A]/25 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-white border border-[#FF6A1A]/20 flex items-center justify-center text-[#FF6A1A] shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              {activeDelegations.map((del) => (
                <div key={del.id} className="text-[13px] text-[#7C2D12]">
                  <span className="font-semibold">
                    {del.status} Away Delegation → {del.delegateName}
                  </span>{' '}
                  <span className="text-[#9A3412]">({del.delegateRole})</span>
                  <div className="text-[12px] text-[#9A3412] mt-0.5 tabular-nums">
                    Dates: <strong>{del.startDate}</strong> to <strong>{del.endDate}</strong> · Scope:{' '}
                    {del.scope} · Reason: {del.reason}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeDelegations.map((del) => (
              <button
                key={del.id}
                type="button"
                onClick={() => onRevokeDelegation(del.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-[#DC2626]/25 hover:bg-[#FEF2F2] text-[#DC2626] text-[12px] font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Revoke Delegation
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="bg-white rounded-[24px] p-6 border border-black/[0.03] shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#FFF3EB] flex items-center justify-center text-[#FF6A1A]">
              <ShieldCheck className="w-4 h-4 stroke-[2]" />
            </div>
            <div>
              <h2 className="text-[17px] font-semibold text-[#171717]">
                Approval Inbox & Delegation
              </h2>
              <p className="text-[12.5px] text-[#777777]">
                Final Proprietor sign-off or temporary delegation while away for refunds, purchases, payroll runs, fee changes & period closing
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 max-w-full">
            <div className="flex items-center gap-1 p-1 bg-[#F4F4F4] rounded-full max-w-full overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setInboxTab('inbox')}
                className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  inboxTab === 'inbox'
                    ? 'bg-white text-[#171717] shadow-xs'
                    : 'text-[#666666] hover:text-[#171717]'
                }`}
              >
                Approval Inbox ({approvals.filter((a) => a.status === 'Pending').length})
              </button>
              <button
                type="button"
                onClick={() => setInboxTab('delegationLog')}
                className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  inboxTab === 'delegationLog'
                    ? 'bg-white text-[#171717] shadow-xs'
                    : 'text-[#666666] hover:text-[#171717]'
                }`}
              >
                Delegation Log ({delegationLogs.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenDelegateAway}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FF6A1A] hover:bg-[#EA5D0B] text-white text-[12.5px] font-semibold cursor-pointer whitespace-nowrap"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Delegate While Away
            </button>
          </div>
        </div>

        {inboxTab === 'inbox' ? (
          <>
            {/* Filter Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-4 border-b border-black/[0.05]">
              <div className="flex items-center gap-1 p-1 bg-[#F4F4F4] rounded-full max-w-full overflow-x-auto no-scrollbar">
                {(['Pending', 'Delegated', 'All', 'Approved', 'Declined'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`px-3 py-1 rounded-full text-[12px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      statusFilter === tab
                        ? 'bg-white text-[#171717] shadow-xs'
                        : 'text-[#666666] hover:text-[#171717]'
                    }`}
                  >
                    {tab}
                    {tab === 'Delegated' && delegatedCount > 0 ? ` (${delegatedCount})` : ''}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter approvals by type"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'All' | ApprovalCategory)}
                className="px-3.5 py-1.5 rounded-full bg-[#F5F5F5] border border-black/[0.05] text-[12.5px] font-medium text-[#171717] focus:outline-none focus:border-[#FF6A1A]"
              >
                <option value="All">All Approval Types</option>
                {(
                  [
                    'Payroll',
                    'Purchase',
                    'Refund',
                    'Fee Structure',
                    'Period Closing',
                    'Admissions',
                    'Discount',
                    'Reconciliation',
                    'Result Override',
                    'Payment Verification',
                    'Mark Correction',
                    'Marks Review',
                    'Expense',
                  ] as ApprovalCategory[]
                ).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {filtered.length === 0 ? (
              <div className="py-10 text-center rounded-2xl bg-[#FAFAFA] border border-black/[0.04]">
                <p className="text-[14px] font-medium text-[#171717]">No items in this approval view.</p>
                <p className="text-[12.5px] text-[#777777] mt-1">
                  Switch status filters or check the Delegation Log for delegated items.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filtered.map((req) => (
                  <div
                    key={req.id}
                    className="p-4 rounded-2xl bg-[#FAFAFA] border border-black/[0.05] flex flex-wrap lg:flex-nowrap items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14.5px] font-semibold text-[#171717]">{req.title}</span>
                        <span
                          className={`text-[11.5px] font-semibold ${
                            req.riskLevel === 'High'
                              ? 'text-[#DC2626]'
                              : req.riskLevel === 'Medium'
                              ? 'text-[#D97706]'
                              : 'text-[#3A8D6B]'
                          }`}
                        >
                          · {req.riskLevel} Risk
                        </span>
                      </div>
                      <div className="mt-1 text-[12px] text-[#666666]">
                        {req.category} · {req.department} · Requested by {req.requestedBy} · {req.submittedAt}
                      </div>
                      <div className="mt-2 text-[12px] text-[#444444] flex flex-wrap items-center gap-2">
                        <span>
                          <strong className="text-[#777777] font-medium">Before:</strong> {req.beforeState}
                        </span>
                        <span aria-hidden="true">→</span>
                        <span>
                          <strong className="text-[#171717] font-medium">After:</strong> {req.afterState}
                        </span>
                      </div>
                      {req.delegatedTo && (
                        <div className="mt-2 text-[12px] text-[#C2410C] font-medium flex flex-wrap items-center gap-2">
                          <span>
                            Delegated to {req.delegatedTo} ({req.delegatedDates})
                          </span>
                          {req.delegatedNote && (
                            <span className="text-[#777777] font-normal">· {req.delegatedNote}</span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 ml-auto flex-wrap">
                      {req.amount !== null && (
                        <div className="text-right mr-1">
                          <div className="text-[11px] text-[#777777]">Impact</div>
                          <div className="text-[16px] font-semibold tabular-nums text-[#171717]">
                            {formatMoney(req.amount, currency, { decimals: 0, hidden: hideNumbers })}
                          </div>
                        </div>
                      )}

                      {req.status === 'Pending' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onApprove(req)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#191919] hover:bg-[#2C2C2C] text-white text-[12.5px] font-medium cursor-pointer whitespace-nowrap"
                          >
                            {req.requiresMfa ? (
                              <Lock className="w-3.5 h-3.5 text-[#FF6A1A]" />
                            ) : (
                              <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                            )}
                            <span>{req.requiresMfa ? 'Approve (MFA)' : 'Approve'}</span>
                          </button>
                          {req.delegatedTo ? (
                            <button
                              type="button"
                              onClick={() => onReclaimDelegatedItem(req)}
                              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#FFF1E8] hover:bg-[#FFE3D0] text-[#C2410C] text-[12.5px] font-medium cursor-pointer whitespace-nowrap"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Reclaim</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onDelegateItem(req)}
                              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-white border border-black/[0.08] hover:bg-[#FFF5EE] hover:text-[#C2410C] text-[12.5px] font-medium text-[#222222] cursor-pointer whitespace-nowrap"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Delegate</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDecline(req)}
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-white border border-black/[0.08] hover:bg-[#FEE2E2] hover:text-[#DC2626] text-[12.5px] font-medium text-[#333333] cursor-pointer whitespace-nowrap"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Decline</span>
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`text-[12.5px] font-semibold ${
                            req.status === 'Approved' ? 'text-[#3A8D6B]' : 'text-[#DC2626]'
                          }`}
                        >
                          {req.status}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          /* Delegation Schedule & Chronological Delegation Log */
          <div className="space-y-5">
            <div>
              <h3 className="text-[14.5px] font-semibold text-[#171717] mb-2.5">
                Away Delegation Schedules ({delegations.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {delegations.map((del) => (
                  <div
                    key={del.id}
                    className={`p-4 rounded-2xl border ${
                      del.status === 'Active' || del.status === 'Scheduled'
                        ? 'bg-[#FFF8F3] border-[#FF6A1A]/25'
                        : 'bg-[#FAFAFA] border-black/[0.05]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-semibold text-[#171717]">
                        {del.delegateName} · {del.delegateRole}
                      </span>
                      <span
                        className={`text-[12px] font-semibold ${
                          del.status === 'Active'
                            ? 'text-[#3A8D6B]'
                            : del.status === 'Scheduled'
                            ? 'text-[#C2410C]'
                            : del.status === 'Revoked'
                            ? 'text-[#DC2626]'
                            : 'text-[#777777]'
                        }`}
                      >
                        {del.status}
                      </span>
                    </div>
                    <div className="mt-1 text-[12px] text-[#555555] tabular-nums">
                      Dates: {del.startDate} to {del.endDate} · Scope: {del.scope}
                    </div>
                    <div className="mt-1 text-[12px] text-[#666666]">
                      Reason: {del.reason} · Created {del.createdAt}
                    </div>
                    {(del.status === 'Active' || del.status === 'Scheduled') && (
                      <button
                        type="button"
                        onClick={() => onRevokeDelegation(del.id)}
                        className="mt-2.5 inline-flex items-center gap-1 text-[12px] font-semibold text-[#DC2626] hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Revoke schedule
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-[14.5px] font-semibold text-[#171717] mb-2.5">
                Immutable Delegation Activity Log ({delegationLogs.length})
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-black/[0.06] text-[12px] font-medium text-[#777777]">
                      <th className="py-2.5 pr-3">Logged</th>
                      <th className="py-2.5 px-3">Action</th>
                      <th className="py-2.5 px-3">Delegate</th>
                      <th className="py-2.5 px-3">Dates</th>
                      <th className="py-2.5 px-3">Scope / Approval Item</th>
                      <th className="py-2.5 pl-3">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.05] text-[12.5px]">
                    {delegationLogs.map((entry) => (
                      <tr key={entry.id} className="hover:bg-[#FAFAFA]">
                        <td className="py-3 pr-3 text-[#666666] whitespace-nowrap tabular-nums">
                          {entry.loggedAt}
                        </td>
                        <td className="py-3 px-3 font-medium text-[#171717] whitespace-nowrap">
                          {entry.action}
                        </td>
                        <td className="py-3 px-3 text-[#171717]">{entry.delegateName}</td>
                        <td className="py-3 px-3 text-[#555555] whitespace-nowrap tabular-nums">
                          {entry.dateRange}
                        </td>
                        <td className="py-3 px-3 text-[#171717]">{entry.scopeOrItem}</td>
                        <td className="py-3 pl-3 text-[#666666]">{entry.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ─── 3. Reports & Controlled Data Exports View ─── */
interface ReportsAndExportsViewProps {
  reports: ReadyReport[];
  exportLogs: ExportLogRecord[];
  onExportReport: (report: ReadyReport) => void;
  onScheduleReport: (report: ReadyReport) => void;
}

export const ReportsAndExportsView: React.FC<ReportsAndExportsViewProps> = ({
  reports,
  exportLogs,
  onExportReport,
  onScheduleReport,
}) => {
  return (
    <div className="space-y-4">
      <section className="bg-white rounded-[24px] p-6 border border-black/[0.03]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#FF6A1A]" />
            <div>
              <h2 className="text-[17px] font-semibold text-[#171717]">
                Ready School Reports & Email Scheduling
              </h2>
              <p className="text-[12.5px] text-[#777777]">
                Every controlled export is audit-logged (and MFA-gated for sensitive academic results, tuition, or staff datasets)
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {reports.map((rep) => (
            <div
              key={rep.id}
              className="p-5 rounded-2xl bg-[#FAFAFA] border border-black/[0.05] flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="font-semibold text-[#FF6A1A]">{rep.category}</span>
                  <span className={rep.sensitive ? 'text-[#C2410C] font-medium' : 'text-[#777777]'}>
                    {rep.sensitive ? 'Sensitive · MFA Logged' : 'Standard Export'}
                  </span>
                </div>
                <h3 className="text-[15px] font-semibold text-[#171717] mt-1.5">{rep.title}</h3>
                <p className="text-[12.5px] text-[#666666] mt-1 leading-relaxed">
                  {rep.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-black/[0.06] space-y-2.5">
                <div className="flex items-center justify-between text-[11.5px] text-[#777777]">
                  <span>Schedule: {rep.scheduleFrequency}</span>
                  <span>Updated {rep.lastGenerated}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onExportReport(rep)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-[#191919] hover:bg-[#2C2C2C] text-white text-[12px] font-medium cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => onScheduleReport(rep)}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-white border border-black/[0.08] hover:bg-[#F2F2F2] text-[12px] font-medium text-[#222222] cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    Schedule
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Controlled Data Export Log */}
      <section className="bg-white rounded-[24px] p-6 border border-black/[0.03]">
        <h3 className="text-[15.5px] font-semibold text-[#171717] mb-3">
          Controlled Data Export Log ({exportLogs.length})
        </h3>
        <div className="divide-y divide-black/[0.05] text-[13px]">
          {exportLogs.map((ex) => (
            <div key={ex.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-medium text-[#171717]">{ex.reportTitle}</span>
                <span className="text-[#777777] text-[12px] ml-2">
                  Exported by {ex.exportedBy} · {ex.exportedAt}
                </span>
              </div>
              <span className="text-[12px] font-medium text-[#2F7A5B]">
                {ex.format} · {ex.sensitive ? 'MFA Verified & Logged' : 'Logged'}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

/* ─── 4. Audit & Activity View ─── */
interface AuditAndActivityViewProps {
  auditLogs: AuditLogEntry[];
}

export const AuditAndActivityView: React.FC<AuditAndActivityViewProps> = ({ auditLogs }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | AuditCategory>('All');
  const [onlyUnusual, setOnlyUnusual] = useState(false);

  const unusualAlerts = auditLogs.filter((l) => l.unusual);
  const filtered = auditLogs.filter((l) => {
    if (onlyUnusual && !l.unusual) return false;
    if (category !== 'All' && l.category !== category) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      l.who.toLowerCase().includes(q) ||
      l.what.toLowerCase().includes(q) ||
      l.before.toLowerCase().includes(q) ||
      l.after.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      {unusualAlerts.length > 0 && (
        <section className="bg-[#FEF2F2] border border-[#DC2626]/20 rounded-[24px] p-5">
          <div className="flex items-center gap-2 text-[#991B1B] font-semibold text-[15px] mb-3">
            <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
            <span>Unusual Activity Alerts ({unusualAlerts.length})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {unusualAlerts.map((alert) => (
              <div key={alert.id} className="p-3.5 rounded-2xl bg-white border border-[#DC2626]/15">
                <div className="text-[13.5px] font-semibold text-[#171717]">{alert.what}</div>
                <div className="text-[12px] text-[#7F1D1D] mt-1">
                  {alert.alertNote || `${alert.who} (${alert.role})`}
                </div>
                <div className="text-[11.5px] text-[#666666] mt-1.5">
                  {alert.who} · {alert.when} · {alert.before} → {alert.after}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="bg-white rounded-[24px] p-6 border border-black/[0.03]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-[17px] font-semibold text-[#171717]">
              Searchable Audit & Sensitive Action Log
            </h2>
            <p className="text-[12px] text-[#777777]">
              Immutable record of who, what, when, before, and after states
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyUnusual(!onlyUnusual)}
              className={`px-3 py-1.5 rounded-full text-[12px] font-medium cursor-pointer ${
                onlyUnusual
                  ? 'bg-[#DC2626] text-white'
                  : 'bg-[#F4F4F4] text-[#444444] hover:bg-[#EAEAEA]'
              }`}
            >
              Unusual Only
            </button>

            <select
              aria-label="Filter audit category"
              value={category}
              onChange={(e) => setCategory(e.target.value as 'All' | AuditCategory)}
              className="px-3 py-1.5 rounded-full bg-[#F4F4F4] border border-black/[0.05] text-[12px] font-medium"
            >
              <option value="All">All Categories</option>
              {(
                ['Approvals', 'Finance', 'Academic', 'Staff', 'Curriculum', 'Exports', 'Security'] as AuditCategory[]
              ).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search actor, action, value..."
                className="w-full pl-8 pr-3 py-1.5 rounded-full bg-[#F6F6F6] border border-black/[0.05] text-[12.5px] focus:outline-none focus:bg-white focus:border-[#FF6A1A]"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-black/[0.06] text-[12px] font-medium text-[#777777]">
                <th className="py-2.5 pr-3">When</th>
                <th className="py-2.5 px-3">Who</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Before</th>
                <th className="py-2.5 pl-3">After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05] text-[12.5px]">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-[#FAFAFA]">
                  <td className="py-3 pr-3 text-[#666666] whitespace-nowrap">{log.when}</td>
                  <td className="py-3 px-3">
                    <div className="font-medium text-[#171717]">{log.who}</div>
                    <div className="text-[11px] text-[#777777]">{log.role}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-medium text-[#171717]">{log.what}</div>
                    <div className="text-[11px] text-[#777777]">{log.category}</div>
                  </td>
                  <td className="py-3 px-3 text-[#666666]">{log.before}</td>
                  <td className="py-3 pl-3 font-medium text-[#171717]">{log.after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

/* ─── 5. Communications View (Notice Composer + Message History) ─── */
interface CommunicationsViewProps {
  notices: SchoolNotice[];
  onSendNotice: (payload: {
    audience: 'All Parents' | 'All Staff' | 'Parents & Staff';
    subject: string;
    body: string;
  }) => void;
}

export const CommunicationsView: React.FC<CommunicationsViewProps> = ({
  notices,
  onSendNotice,
}) => {
  const [audience, setAudience] = useState<'All Parents' | 'All Staff' | 'Parents & Staff'>(
    'All Parents'
  );
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<{ subject?: string | undefined; body?: string | undefined }>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: typeof errors = {};
    if (!subject.trim()) errs.subject = 'Notice subject is required.';
    if (body.trim().length < 10) errs.body = 'Enter a message of at least 10 characters.';
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    onSendNotice({ audience, subject: subject.trim(), body: body.trim() });
    setSubject('');
    setBody('');
    setErrors({});
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <section className="lg:col-span-5 bg-white rounded-[24px] p-6 border border-black/[0.03]">
        <div className="flex items-center gap-2.5 mb-4">
          <Megaphone className="w-5 h-5 text-[#FF6A1A]" />
          <div>
            <h2 className="text-[16px] font-semibold text-[#171717]">
              Broadcast Official School Notice
            </h2>
            <p className="text-[12px] text-[#777777]">
              Send direct notices to all parents or all staff
            </p>
          </div>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#555555] mb-1.5">
              Recipients
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['All Parents', 'All Staff', 'Parents & Staff'] as const).map((aud) => (
                <button
                  key={aud}
                  type="button"
                  onClick={() => setAudience(aud)}
                  className={`py-2 px-2 rounded-xl text-[12px] font-medium cursor-pointer ${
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
              placeholder="e.g. Term 1 Report Release Notice"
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
              Notice Content
            </label>
            <textarea
              rows={5}
              placeholder="Write your notice..."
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

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#FF6A1A] hover:bg-[#EA5D0B] text-white text-[13px] font-semibold cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Send Notice to {audience}
          </button>
        </form>
      </section>

      <section className="lg:col-span-7 bg-white rounded-[24px] p-6 border border-black/[0.03]">
        <h2 className="text-[16px] font-semibold text-[#171717] mb-4">
          Message History ({notices.length})
        </h2>
        <div className="space-y-3">
          {notices.map((n) => (
            <div
              key={n.id}
              className="p-4 rounded-2xl bg-[#FAFAFA] border border-black/[0.05]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[14px] font-semibold text-[#171717]">{n.subject}</span>
                <span className="text-[11.5px] font-semibold text-[#FF6A1A]">{n.audience}</span>
              </div>
              <p className="text-[13px] text-[#555555] mt-1.5 leading-relaxed">{n.body}</p>
              <div className="mt-2.5 pt-2 border-t border-black/[0.05] flex flex-wrap items-center justify-between text-[11.5px] text-[#777777]">
                <span>Sent by {n.sentBy} · {n.sentAt}</span>
                <span className="inline-flex items-center gap-1 text-[#3A8D6B] font-medium tabular-nums">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Delivered to {n.recipientsCount.toLocaleString()} recipients
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

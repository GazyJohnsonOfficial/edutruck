import { useQuery } from '@tanstack/react-query';
import {
  academicProgramOverview,
  budgetVsActual,
  discountRefundLedger,
  listBudgetLines,
  listCashierSessions,
  listChangeRequests,
  listDelegations,
  listExpenses,
  listExportLog,
  listLeaveRequests,
  listNotices,
  listReconciliations,
  listReportSchedules,
  pettyCashSummary,
  schoolRoleCatalog,
  schoolSettingsOverview,
  staffDirectory,
  staffOverview,
  storeOverview,
  type BudgetLineRow,
  type BudgetVsActualRow,
  type CashierSessionRow,
  type DailyReconciliationRow,
  type ReportScheduleRow,
  type StaffDirectoryEntry,
  type StoreOverview,
} from '@edutrack/api-client';
import { useActiveSchool } from '../../../lib/active-school';
import type {
  AcademicProgramOverview,
  AdminChangeRequest,
  ApprovalDelegation,
  BudgetLine,
  CashierSession,
  DelegationStatus,
  DiscountRefundEntry,
  ExpenseEntry,
  ExportLogRecord,
  LeaveRequestItem,
  ReadyReport,
  SchoolNotice,
  SchoolRoleDefinition,
  SchoolSettingsSnapshot,
  StaffMemberOverview,
} from '../types/school';

/**
 * Live data for the portal's Finance / Operations / Governance sections.
 * All lists are RLS-scoped table reads; decisions go through RPCs.
 * Falls back to bundled preview data when no school is active.
 */

const cedis = (p: number | null | undefined) => (p ?? 0) / 100;

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

const BUDGET_COLORS = ['#FF6A1A', '#3A8D6B', '#6366F1', '#F59E0B', '#EC4899', '#0EA5E9'];

const ROLE_LABELS: Record<string, string> = {
  director: 'Director',
  administrator: 'Administrator',
  headteacher: 'Headteacher',
  teacher: 'Teacher',
  accountant: 'Accountant',
  hr: 'HR',
  store_staff: 'Store Staff',
};

const DELEGATION_SCOPES = [
  'All Approvals',
  'Routine & Medium Risk',
  'Finance & Refunds Only',
  'Academic & Leave Only',
  'Item',
] as const;

const DELEGATION_STATUS: Record<string, DelegationStatus> = {
  scheduled: 'Scheduled',
  active: 'Active',
  ended: 'Ended',
  revoked: 'Revoked',
};

export interface OperationalData {
  directory: StaffDirectoryEntry[] | null;
  nameOfMembership: (membershipId: string) => string;
  nameOfUser: (userId: string) => string;
  roleOf: (membershipId: string) => string;
  expenses: ExpenseEntry[] | null;
  budgetLines: BudgetLine[] | null;
  delegations: ApprovalDelegation[] | null;
  notices: SchoolNotice[] | null;
  exportLogs: ExportLogRecord[] | null;
  changeRequests: AdminChangeRequest[] | null;
  staff: StaffMemberOverview[] | null;
  academicPrograms: AcademicProgramOverview[] | null;
  schoolSettings: SchoolSettingsSnapshot | null;
  pettyCashBalance: number | null;
  discountRefunds: DiscountRefundEntry[] | null;
  schoolRoles: SchoolRoleDefinition[] | null;
  storeOverview: StoreOverview | null;
  leaveRequests: LeaveRequestItem[] | null;
  cashierSessions: CashierSession[] | null;
  reportSchedules: ReportScheduleRow[] | null;
}

export function useOperationalData(): OperationalData {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const enabled = !!schoolId;
  const stale = { retry: false as const, staleTime: 60_000 };

  const directory = useQuery({
    queryKey: ['director', 'ops', 'directory', schoolId],
    queryFn: () => staffDirectory(schoolId!),
    enabled,
    ...stale,
  });
  const expenses = useQuery({
    queryKey: ['director', 'ops', 'expenses', schoolId],
    queryFn: () => listExpenses(schoolId!),
    enabled,
    ...stale,
  });
  const budget = useQuery({
    queryKey: ['director', 'ops', 'budget-vs-actual', schoolId],
    queryFn: () => budgetVsActual(schoolId!),
    enabled,
    ...stale,
  });
  const budgetLines = useQuery({
    queryKey: ['director', 'ops', 'budget-lines', schoolId],
    queryFn: () => listBudgetLines(schoolId!),
    enabled,
    ...stale,
  });
  const delegations = useQuery({
    queryKey: ['director', 'ops', 'delegations', schoolId],
    queryFn: () => listDelegations(schoolId!),
    enabled,
    ...stale,
  });
  const notices = useQuery({
    queryKey: ['director', 'ops', 'notices', schoolId],
    queryFn: () => listNotices(schoolId!),
    enabled,
    ...stale,
  });
  const schedules = useQuery({
    queryKey: ['director', 'ops', 'schedules', schoolId],
    queryFn: () => listReportSchedules(schoolId!),
    enabled,
    ...stale,
  });
  const exportLog = useQuery({
    queryKey: ['director', 'ops', 'export-log', schoolId],
    queryFn: () => listExportLog(schoolId!),
    enabled,
    ...stale,
  });
  const changeRequests = useQuery({
    queryKey: ['director', 'ops', 'change-requests', schoolId],
    queryFn: () => listChangeRequests(schoolId!),
    enabled,
    ...stale,
  });
  const leave = useQuery({
    queryKey: ['director', 'ops', 'leave', schoolId],
    queryFn: () => listLeaveRequests(schoolId!),
    enabled,
    ...stale,
  });
  const sessions = useQuery({
    queryKey: ['director', 'ops', 'sessions', schoolId],
    queryFn: () => listCashierSessions(schoolId!),
    enabled,
    ...stale,
  });
  const recon = useQuery({
    queryKey: ['director', 'ops', 'recon', schoolId],
    queryFn: () => listReconciliations(schoolId!),
    enabled,
    ...stale,
  });
  const staffOv = useQuery({
    queryKey: ['director', 'ops', 'staff-overview', schoolId],
    queryFn: () => staffOverview(schoolId!),
    enabled,
    ...stale,
  });
  const programs = useQuery({
    queryKey: ['director', 'ops', 'programs', schoolId],
    queryFn: () => academicProgramOverview(schoolId!),
    enabled,
    ...stale,
  });
  const settings = useQuery({
    queryKey: ['director', 'ops', 'settings', schoolId],
    queryFn: () => schoolSettingsOverview(schoolId!),
    enabled,
    ...stale,
  });
  const petty = useQuery({
    queryKey: ['director', 'ops', 'petty-cash', schoolId],
    queryFn: () => pettyCashSummary(schoolId!),
    enabled,
    ...stale,
  });
  const ledger = useQuery({
    queryKey: ['director', 'ops', 'discount-ledger', schoolId],
    queryFn: () => discountRefundLedger(schoolId!),
    enabled,
    ...stale,
  });
  const store = useQuery({
    queryKey: ['director', 'ops', 'store-overview', schoolId],
    queryFn: () => storeOverview(schoolId!),
    enabled,
    ...stale,
  });
  const roleCatalog = useQuery({
    queryKey: ['director', 'ops', 'role-catalog', schoolId],
    queryFn: () => schoolRoleCatalog(schoolId!),
    enabled,
    ...stale,
  });

  const dir: StaffDirectoryEntry[] = directory.data ?? [];
  const nameOfMembership = (membershipId: string) =>
    dir.find((d) => d.membership_id === membershipId)?.full_name ?? 'Staff member';
  const nameOfUser = (userId: string) =>
    dir.find((d) => d.user_id === userId)?.full_name ?? 'Staff member';
  const roleOf = (membershipId: string) => {
    const roles = dir.find((d) => d.membership_id === membershipId)?.roles ?? [];
    return roles.map((r) => ROLE_LABELS[r] ?? r).join(', ') || 'Staff';
  };

  const budgetRows: BudgetVsActualRow[] = budget.data ?? [];
  const budgetLineRows: BudgetLineRow[] = budgetLines.data ?? [];

  return {
    directory: directory.data ? dir : null,
    nameOfMembership,
    nameOfUser,
    roleOf,
    expenses: expenses.data
      ? expenses.data.map((e) => ({
          id: `live-exp-${e.id}`,
          title: e.description,
          vendor: e.vendor ?? '—',
          category: e.cost_center,
          amount: cedis(e.amount_pesewas),
          date: fmtDate(e.spent_on),
          status:
            e.status === 'settled' || e.status === 'approved'
              ? ('Settled' as const)
              : ('Pending Approval' as const),
        }))
      : null,
    budgetLines:
      budgetRows.length > 0
        ? budgetRows.map((b, i) => ({
            id: `live-bud-${b.cost_center}`,
            category: b.cost_center,
            allocated: cedis(b.budget_pesewas),
            spent: cedis(b.actual_pesewas),
            color: BUDGET_COLORS[i % BUDGET_COLORS.length] ?? '#FF6A1A',
          }))
        : budgetLineRows.length > 0
          ? budgetLineRows.map((b, i) => ({
              id: `live-budline-${b.id}`,
              category: b.cost_center,
              allocated: cedis(b.approved_pesewas),
              spent: 0,
              color: BUDGET_COLORS[i % BUDGET_COLORS.length] ?? '#FF6A1A',
            }))
          : budget.data !== undefined || budgetLines.data !== undefined
            ? []
            : null,
    delegations: delegations.data
      ? delegations.data.map((d) => ({
          id: `live-del-${d.id}`,
          delegator: 'You',
          delegateName: nameOfMembership(d.delegate_membership_id),
          delegateRole: roleOf(d.delegate_membership_id),
          startDate: fmtDate(d.starts_on),
          endDate: fmtDate(d.ends_on),
          scope: (DELEGATION_SCOPES as readonly string[]).includes(d.scope)
            ? (d.scope as ApprovalDelegation['scope'])
            : 'All Approvals',
          reason: d.reason,
          status: DELEGATION_STATUS[d.status] ?? 'Scheduled',
          createdAt: fmtDateTime(d.created_at),
          itemKind: d.item_kind ?? undefined,
          itemId: d.item_id ?? undefined,
          itemTitle: d.item_title ?? undefined,
        }))
      : null,
    notices: notices.data
      ? notices.data.map((n) => ({
          id: `live-notice-${n.id}`,
          audience:
            n.audience === 'parents'
              ? ('All Parents' as const)
              : n.audience === 'staff'
                ? ('All Staff' as const)
                : ('Parents & Staff' as const),
          subject: n.subject,
          body: n.body,
          sentBy: nameOfUser(n.created_by),
          sentAt: fmtDateTime(n.sent_at),
          recipientsCount: n.recipient_count,
        }))
      : null,
    exportLogs: exportLog.data
      ? exportLog.data.map((e) => ({
          id: `live-export-${e.id}`,
          reportTitle: e.report_key,
          exportedBy: nameOfUser(e.exported_by),
          exportedAt: fmtDateTime(e.created_at),
          format: 'CSV' as const,
          sensitive: e.sensitive,
        }))
      : null,
    changeRequests: changeRequests.data
      ? changeRequests.data.map((r) => ({
          id: `live-req-${r.id}`,
          targetArea: /role/i.test(r.area)
            ? ('Roles & Access' as const)
            : ('School Settings' as const),
          summary: `${r.area}: ${r.details}`,
          submittedAt: fmtDate(r.created_at),
          status: 'Sent to Administrator' as const,
        }))
      : null,
    staff: staffOv.data
      ? staffOv.data.filter((s) => s.active).map((s) => ({
          id: `live-staff-${s.membership_id}`,
          name: s.full_name,
          department: s.department || '—',
          role: s.role_names || 'Staff',
          attendanceToday: s.on_leave_today ? ('On Leave' as const) : ('Present' as const),
          appraisalStatus:
            s.appraisal_status === 'completed'
              ? ('Completed' as const)
              : s.appraisal_status === 'overdue'
                ? ('Overdue' as const)
                : ('In Review' as const),
          contractExpiry: s.contract_end ? fmtDate(s.contract_end) : '—',
          expiringSoon: s.contract_expiring_soon,
          monthlyPayroll: cedis(s.monthly_salary_pesewas),
        }))
      : null,
    academicPrograms: programs.data
      ? programs.data.map((p) => ({
          id: `live-prog-${p.program_id}`,
          programId: p.program_id,
          reviewId: p.review_id ?? undefined,
          divisionName: p.division_name,
          code: p.code,
          departmentHead: p.department_head || '—',
          category: (['STEM & Labs', 'Exam Cohort', 'Humanities', 'Computing & Math'] as const).includes(
            p.category as never
          )
            ? (p.category as AcademicProgramOverview['category'])
            : 'Humanities',
          syllabusCoveragePct: Number(p.syllabus_coverage_pct) || 0,
          moderationTargetPct: Number(p.moderation_target_pct) || 100,
          passBenchmarkPct: Number(p.pass_benchmark_pct) || 50,
          grantAllocation: cedis(p.grant_allocation_pesewas),
          moderationStatus:
            p.moderation_status === 'verified'
              ? ('Verified' as const)
              : p.moderation_status === 'follow_up'
                ? ('Follow-Up Due' as const)
                : ('Pending Sign-Off' as const),
          flaggedGap: p.flagged_gap || '—',
        }))
      : null,
    schoolSettings: settings.data
      ? {
          schoolName: settings.data.school_name,
          motto: settings.data.motto,
          academicYear: settings.data.academic_year,
          currentTerm: settings.data.current_term,
          termDates: settings.data.term_dates,
          nextHoliday: settings.data.next_break,
          gradingScheme: settings.data.grading_scheme.map((g) => ({
            grade: g.grade,
            range: g.range_txt,
            remark: g.remark,
          })),
          feePolicy: {
            gracePeriodDays: settings.data.fee_policy.grace_period_days,
            latePenaltyPct: settings.data.fee_policy.late_penalty_pct,
            siblingDiscountPct: settings.data.fee_policy.sibling_discount_pct,
            bursarDailyCashLimit: settings.data.fee_policy.bursar_daily_cash_limit,
          },
          branding: {
            primaryColor: settings.data.branding.primary_color,
            accentColor: settings.data.branding.accent_color,
            crestLabel: settings.data.branding.crest_label,
          },
        }
      : null,
    pettyCashBalance: petty.data ? cedis(petty.data.balance_pesewas) : null,
    discountRefunds: ledger.data
      ? ledger.data.map((r) => ({
          id: `live-dr-${r.id}`,
          type: r.entry_type,
          studentOrFamily: r.student_name,
          reason: r.reason,
          amount: cedis(r.amount_pesewas),
          date: fmtDate(r.entry_date),
          status: r.status,
        }))
      : null,
    schoolRoles: roleCatalog.data
      ? roleCatalog.data.map((r) => {
          const modules = [...new Set(r.permissions.map((p) => p.module))];
          const hasSensitive = r.permissions.some((p) => p.is_sensitive);
          return {
            id: `live-role-${r.role_id}`,
            roleName: r.name,
            holders: r.holders,
            holderCount: r.holders.length,
            scope: modules.length
              ? modules.map((m) => m.charAt(0).toUpperCase() + m.slice(1)).join(', ')
              : '—',
            permissions: r.permissions.map((p) => p.description || p.key),
            restrictions: hasSensitive
              ? 'Sensitive actions require MFA verification'
              : 'All actions are permission-gated and audit-logged',
          } satisfies SchoolRoleDefinition;
        })
      : null,
    storeOverview: store.data ?? null,
    leaveRequests: leave.data
      ? leave.data.map((l) => ({
          id: `live-leave-${l.id}`,
          staffName: nameOfMembership(l.membership_id),
          department: '—',
          dates: `${fmtDate(l.starts_on)} → ${fmtDate(l.ends_on)}`,
          reason: l.reason,
          status:
            l.status === 'approved'
              ? ('Approved' as const)
              : l.status === 'rejected'
                ? ('Declined' as const)
                : ('Pending' as const),
        }))
      : null,
    cashierSessions:
      sessions.data || recon.data
        ? buildCashierSessions(
            sessions.data ?? [],
            recon.data ?? [],
            nameOfMembership,
          )
        : null,
    reportSchedules: schedules.data ?? null,
  };
}

const SCHEDULE_FREQ: Record<ReportScheduleRow['cadence'], ReadyReport['scheduleFrequency']> = {
  weekly: 'Weekly',
  monthly: 'Monthly',
  end_of_term: 'End of Term',
  paused: 'None',
};

/** Overlay live report_schedules rows onto the report catalog. */
export function mergeReportSchedules(
  reports: ReadyReport[],
  schedules: ReportScheduleRow[] | null,
): ReadyReport[] {
  // schedules === null means no live school (preview) — keep bundled defaults.
  // An empty array means the school genuinely has no schedules configured.
  if (schedules === null) return reports;
  const byKey = new Map(schedules.map((s) => [s.report_key, s]));
  return reports.map((r) => {
    const s = r.key ? byKey.get(r.key) : undefined;
    return {
      ...r,
      scheduleFrequency: s ? (SCHEDULE_FREQ[s.cadence] ?? 'None') : 'None',
      scheduledRecipient: s ? s.recipients.join(', ') : '',
    };
  });
}

/**
 * Build the ready-made report catalog for live mode: titles/descriptions are
 * product definitions, but last-generated and schedule info come from the
 * real export_log / report_schedules rows — never bundled mock values.
 */
export function buildLiveReports(
  catalog: ReadyReport[],
  exportLogs: ExportLogRecord[] | null,
  schedules: ReportScheduleRow[] | null,
): ReadyReport[] {
  const lastByKey = new Map<string, string>();
  for (const e of exportLogs ?? []) {
    if (e.reportTitle && !lastByKey.has(e.reportTitle)) lastByKey.set(e.reportTitle, e.exportedAt);
  }
  const schedByKey = new Map((schedules ?? []).map((s) => [s.report_key, s]));
  return catalog.map((r) => {
    const s = r.key ? schedByKey.get(r.key) : undefined;
    return {
      ...r,
      lastGenerated: (r.key && lastByKey.get(r.key)) || 'Never',
      scheduleFrequency: s ? (SCHEDULE_FREQ[s.cadence] ?? 'None') : 'None',
      scheduledRecipient: s ? s.recipients.join(', ') : '',
    };
  });
}

function buildCashierSessions(
  sessionRows: CashierSessionRow[],
  reconRows: DailyReconciliationRow[],
  nameOfMembership: (membershipId: string) => string,
): CashierSession[] {
  if (reconRows.length > 0) {
    return reconRows.slice(0, 30).map((r) => ({
      id: `live-recon-${r.id}`,
      cashier: 'Bursar',
      desk: '—',
      shiftDate: fmtDate(r.business_date),
      collectedCash: cedis(r.counted_pesewas),
      collectedDigital: 0,
      variance: cedis(r.variance_pesewas),
      status:
        r.status === 'signed_off' && r.variance_pesewas === 0
          ? ('Balanced' as const)
          : ('Variance Flagged' as const),
    }));
  }
  return sessionRows.slice(0, 30).map((s) => ({
    id: `live-sess-${s.id}`,
    cashier: nameOfMembership(s.cashier_membership_id),
    desk: s.kind === 'fees' ? 'Fees Desk' : 'Store Till',
    shiftDate: fmtDate(s.opened_at),
    collectedCash: cedis(s.counted_cash_pesewas),
    collectedDigital: 0,
    variance: cedis(s.variance_pesewas),
    status:
      s.status === 'closed' && (s.variance_pesewas ?? 0) === 0
        ? ('Balanced' as const)
        : ('Variance Flagged' as const),
  }));
}

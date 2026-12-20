import { useQuery } from '@tanstack/react-query';
import {
  academicOverview,
  academicTrends,
  approvalsQueue,
  arrearsByClass,
  attendanceOutliers,
  auditFeed,
  classPerformance,
  dailyCollections,
  directorKpis,
  financeSeries,
  listNotifications,
  paymentMethodMix,
  subjectPerformance,
  type AcademicOverviewRow,
  type AcademicTrendRow,
  type ApprovalQueueItem,
  type ArrearsByClassRow,
  type AttendanceOutlierRow,
  type AuditFeedItem,
  type ClassPerformanceRow,
  type DailyCollectionRow,
  type FinanceSeriesPoint,
  type PaymentMethodMixRow,
  type SubjectPerformanceRow,
} from '@edutrack/api-client';
import { useActiveSchool } from '../../../lib/active-school';
import { usePermissions } from '../../permissions/use-permissions';
import type {
  ApprovalCategory,
  ApprovalRequest,
  ApprovalSourceRef,
  AttendanceOutlier,
  AuditCategory,
  AuditLogEntry,
  ClassPerformance,
  DailyCollectionTrend,
  MonthlyCollection,
  NotificationItem,
  SubjectPerformance,
} from '../types/school';

/**
 * Live data layer for the executive portal. Every query is permission-gated
 * server-side (RLS/RPC); when there is no active school or the backend is
 * unreachable the portal falls back to its bundled preview data.
 */

const pesewasToCedis = (p: number | null | undefined) => (p ?? 0) / 100;

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

function timeAgo(iso: string): string {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

const QUEUE_CATEGORY_MAP: Record<string, ApprovalCategory> = {
  'Discount / adjustment': 'Discount',
  Refund: 'Refund',
  'Payment verification': 'Payment Verification',
  'Mark correction': 'Mark Correction',
  'Marks review': 'Marks Review',
  'Expense approval': 'Expense',
};

const QUEUE_DEPARTMENT: Record<string, string> = {
  adjustments: 'Finance',
  refunds: 'Finance',
  payments: 'Finance',
  mark_corrections: 'Academics',
  mark_sheets: 'Academics',
  expenses: 'Finance',
};

const REF_KIND_MAP: Record<string, ApprovalSourceRef['kind']> = {
  adjustments: 'adjustment',
  refunds: 'refund',
  payments: 'payment',
  mark_corrections: 'mark_correction',
  mark_sheets: 'mark_sheet',
  expenses: 'expense',
};

export function mapQueueItem(item: ApprovalQueueItem): ApprovalRequest {
  const kind = REF_KIND_MAP[item.ref_kind] ?? 'adjustment';
  const finance =
    kind === 'adjustment' || kind === 'refund' || kind === 'payment' || kind === 'expense';
  return {
    id: `live-${item.ref_kind}-${item.id}`,
    title: item.title,
    category: QUEUE_CATEGORY_MAP[item.category] ?? 'Discount',
    requestedBy: item.requested_by_name ?? 'Staff member',
    department: QUEUE_DEPARTMENT[item.ref_kind] ?? 'School',
    amount: item.amount_pesewas != null ? pesewasToCedis(item.amount_pesewas) : null,
    impactSummary: item.title,
    beforeState: 'Pending review',
    afterState: 'Decision recorded in audit log',
    riskLevel: kind === 'refund' ? 'High' : finance ? 'Medium' : 'Routine',
    submittedAt: formatDateTime(item.created_at),
    status: 'Pending',
    requiresMfa: finance,
    source: { kind, id: item.id },
  };
}

function auditCategory(item: AuditFeedItem): AuditCategory {
  const t = `${item.table_name} ${item.action}`.toLowerCase();
  if (t.includes('export')) return 'Exports';
  if (t.includes('auth') || t.includes('session') || t.includes('role') || t.includes('user'))
    return 'Security';
  if (
    t.includes('payment') ||
    t.includes('bill') ||
    t.includes('refund') ||
    t.includes('adjustment') ||
    t.includes('finance') ||
    t.includes('recon') ||
    t.includes('expense')
  )
    return 'Finance';
  if (
    t.includes('mark') ||
    t.includes('result') ||
    t.includes('report') ||
    t.includes('student') ||
    t.includes('class') ||
    t.includes('subject') ||
    t.includes('attendance') ||
    t.includes('academic')
  )
    return 'Academic';
  if (t.includes('staff') || t.includes('payroll') || t.includes('leave')) return 'Staff';
  if (item.action.startsWith('approval') || item.action.includes('.approved') || item.action.includes('.declined'))
    return 'Approvals';
  return 'Approvals';
}

function summarize(value: unknown): string {
  if (value == null) return '—';
  if (typeof value === 'string') return value.length > 120 ? `${value.slice(0, 117)}…` : value;
  try {
    const s = JSON.stringify(value);
    return s.length > 120 ? `${s.slice(0, 117)}…` : s;
  } catch {
    return '—';
  }
}

export function mapAuditItem(item: AuditFeedItem): AuditLogEntry {
  const unusual =
    item.action.includes('sensitive') ||
    item.action.includes('delete') ||
    item.action.includes('export') ||
    item.action === 'payment.rejected';
  return {
    id: `live-audit-${item.id}`,
    who: item.actor_name ?? 'System',
    role: 'Staff',
    what: `${item.action.replace(/[._]/g, ' ')} · ${item.table_name}`,
    category: auditCategory(item),
    when: formatDateTime(item.at),
    before: summarize(item.old_data),
    after: summarize(item.new_data),
    unusual,
    ...(unusual ? { alertNote: 'Flagged for director review' } : {}),
  };
}

const NOTIF_CATEGORY_KEYWORDS: [RegExp, NotificationItem['category']][] = [
  [/approv|decision|sign-off/i, 'Approvals'],
  [/secur|login|mfa|password|session/i, 'Security'],
  [/fee|payment|bill|finance|refund|collection/i, 'Finance'],
  [/mark|result|report|academic|attendance|term/i, 'Academic'],
];

export function mapNotification(item: {
  id: string;
  title: string;
  body: string | null;
  type: string;
  read_at: string | null;
  created_at: string;
}): NotificationItem {
  const haystack = `${item.type} ${item.title} ${item.body ?? ''}`;
  const category =
    NOTIF_CATEGORY_KEYWORDS.find(([re]) => re.test(haystack))?.[1] ?? 'Approvals';
  return {
    id: `live-notif-${item.id}`,
    title: item.title,
    detail: item.body ?? '',
    time: timeAgo(item.created_at),
    unread: item.read_at == null,
    category,
  };
}

export function mapClassPerformance(row: ClassPerformanceRow): ClassPerformance {
  return {
    id: `live-cls-${row.class_id}`,
    classId: row.class_id,
    className: row.class_name,
    gradeLead: row.grade_lead,
    students: row.students,
    meanScore: row.mean_score,
    prevTermScore: row.prev_term_score,
    rank: row.rank,
    attendanceRate: row.attendance_rate,
    reportStatus: row.report_status,
    missingSubjects: row.missing_subjects ?? [],
    arrearsAmount: pesewasToCedis(row.arrears_amount_pesewas),
  };
}

export function mapSubjectPerformance(row: SubjectPerformanceRow): SubjectPerformance {
  return {
    subject: row.subject,
    department: row.department || 'General',
    termAvg: row.term_avg ?? 0,
    prevAvg: row.prev_avg ?? 0,
    passRate: row.pass_rate ?? 0,
  };
}

export function mapAcademicTrend(row: AcademicTrendRow) {
  return {
    term: row.term_label,
    schoolMean: row.school_mean ?? 0,
    passRate: row.pass_rate ?? 0,
    attendance: row.attendance_rate ?? 0,
  };
}

/** finance_series months -> chart points; collected is in GH₵ thousands. */
export function mapFinanceSeriesToChart(points: FinanceSeriesPoint[]): MonthlyCollection[] {
  return points.map((p) => ({
    label: p.month.split(' ')[0] ?? p.month,
    collected: pesewasToCedis(p.collected_pesewas) / 1000,
    academicAvg: 0,
  }));
}

export function mapDailyCollections(rows: DailyCollectionRow[]): DailyCollectionTrend[] {
  const avg =
    rows.length > 0
      ? Math.round(
          rows.reduce((s, r) => s + pesewasToCedis(r.collected_pesewas), 0) / rows.length
        )
      : 0;
  return rows.map((r) => {
    const d = new Date(`${r.date}T00:00:00`);
    return {
      day: r.label,
      date: r.date,
      dateLabel: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
      collected: pesewasToCedis(r.collected_pesewas),
      target: avg,
      receipts: r.payment_count,
      topChannel: '—',
    };
  });
}

export function mapAttendanceOutliers(rows: AttendanceOutlierRow[]): AttendanceOutlier[] {
  return rows
    .filter((r) => r.rate != null && r.rate < (r.target_pct ?? 95))
    .map((r, i) => ({
      id: `live-outlier-${i}`,
      groupName: r.class_name,
      groupType: 'Student Cohort' as const,
      lead: '',
      attendanceRate: r.rate ?? 0,
      benchmarkRate: r.target_pct ?? 95,
      flaggedCount: r.total - r.attended,
      severity: (r.rate ?? 100) < 90 ? ('High' as const) : ('Moderate' as const),
      primaryCause: '—',
    }));
}

export function mapArrearsByClass(rows: ArrearsByClassRow[]) {
  return rows.map((r) => ({
    className: r.class_name,
    balance: pesewasToCedis(r.arrears_pesewas),
  }));
}

export function mapPaymentMethodMix(rows: PaymentMethodMixRow[]) {
  const labels: Record<string, string> = {
    cash: 'Bursar desk cash',
    mobile_money: 'Mobile money',
    bank: 'Bank transfer',
    card: 'Parent portal card',
    online: 'Online payment',
  };
  return rows.map((r) => ({
    method: r.method,
    label: labels[r.method] ?? r.method,
    sharePct: r.share_pct ?? 0,
    total: pesewasToCedis(r.total_pesewas),
  }));
}

export interface LiveDirectorData {
  kpis: {
    enrolment: number;
    staffCount: number;
    feesBilled: number;
    feesCollected: number;
    arrears: number;
    attendanceRate: number | null;
    pendingApprovals: number;
    academicYear: string | null;
    currentTerm: string | null;
  } | null;
  approvals: ApprovalRequest[] | null;
  auditLogs: AuditLogEntry[] | null;
  notifications: NotificationItem[] | null;
  financeSeries: FinanceSeriesPoint[] | null;
  academicOverview: AcademicOverviewRow[] | null;
  classPerformance: ClassPerformance[] | null;
  subjectPerformance: SubjectPerformance[] | null;
  academicTrends: { term: string; schoolMean: number; passRate: number; attendance: number }[] | null;
  dailyCollections: DailyCollectionTrend[] | null;
  attendanceOutliers: AttendanceOutlier[] | null;
  arrearsByClass: { className: string; balance: number }[] | null;
  paymentMethodMix: { method: string; label: string; sharePct: number; total: number }[] | null;
  monthlyCollections: { label: string; amount: number; billed: number }[] | null;
}

export function useDirectorData(): LiveDirectorData {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const { permissions } = usePermissions();
  const canViewAudit = permissions.has('audit.view');
  const enabled = !!schoolId;

  const kpis = useQuery({
    queryKey: ['director', 'kpis', schoolId],
    queryFn: () => directorKpis(schoolId!),
    enabled,
    retry: false,
    staleTime: 60_000,
  });
  const queue = useQuery({
    queryKey: ['director', 'approvals', schoolId],
    queryFn: () => approvalsQueue(schoolId!),
    enabled,
    retry: false,
    staleTime: 30_000,
  });
  const audit = useQuery({
    queryKey: ['director', 'audit', schoolId],
    queryFn: () => auditFeed(schoolId!, { limit: 100 }),
    enabled: enabled && canViewAudit,
    retry: false,
    staleTime: 60_000,
  });
  const finance = useQuery({
    queryKey: ['director', 'finance-series', schoolId],
    queryFn: () => financeSeries(schoolId!, 12),
    enabled,
    retry: false,
    staleTime: 120_000,
  });
  const academic = useQuery({
    queryKey: ['director', 'academic', schoolId],
    queryFn: () => academicOverview(schoolId!),
    enabled,
    retry: false,
    staleTime: 120_000,
  });
  const notifications = useQuery({
    queryKey: ['director', 'notifications'],
    queryFn: () => listNotifications(30),
    enabled,
    retry: false,
    staleTime: 60_000,
  });
  const classPerf = useQuery({
    queryKey: ['director', 'class-performance', schoolId],
    queryFn: () => classPerformance(schoolId!),
    enabled,
    retry: false,
    staleTime: 120_000,
  });
  const subjPerf = useQuery({
    queryKey: ['director', 'subject-performance', schoolId],
    queryFn: () => subjectPerformance(schoolId!),
    enabled,
    retry: false,
    staleTime: 120_000,
  });
  const trends = useQuery({
    queryKey: ['director', 'academic-trends', schoolId],
    queryFn: () => academicTrends(schoolId!),
    enabled,
    retry: false,
    staleTime: 300_000,
  });
  const daily = useQuery({
    queryKey: ['director', 'daily-collections', schoolId],
    queryFn: () => dailyCollections(schoolId!, 35),
    enabled,
    retry: false,
    staleTime: 120_000,
  });
  const outliers = useQuery({
    queryKey: ['director', 'attendance-outliers', schoolId],
    queryFn: () => attendanceOutliers(schoolId!),
    enabled,
    retry: false,
    staleTime: 300_000,
  });
  const arrears = useQuery({
    queryKey: ['director', 'arrears-by-class', schoolId],
    queryFn: () => arrearsByClass(schoolId!),
    enabled,
    retry: false,
    staleTime: 120_000,
  });
  const methodMix = useQuery({
    queryKey: ['director', 'payment-method-mix', schoolId],
    queryFn: () => paymentMethodMix(schoolId!),
    enabled,
    retry: false,
    staleTime: 300_000,
  });

  return {
    kpis: kpis.data
      ? {
          enrolment: kpis.data.enrolments_current,
          staffCount: kpis.data.staff_count,
          feesBilled: pesewasToCedis(kpis.data.fees_billed_pesewas),
          feesCollected: pesewasToCedis(kpis.data.fees_collected_pesewas),
          arrears: pesewasToCedis(kpis.data.fees_arrears_pesewas),
          attendanceRate: kpis.data.attendance_rate_today,
          pendingApprovals: kpis.data.pending_approvals,
          academicYear: kpis.data.academic_year,
          currentTerm: kpis.data.current_term,
        }
      : null,
    approvals: queue.data ? queue.data.map(mapQueueItem) : null,
    auditLogs: audit.data ? audit.data.map(mapAuditItem) : null,
    notifications: notifications.data ? notifications.data.map(mapNotification) : null,
    financeSeries: finance.data ?? null,
    academicOverview: academic.data ?? null,
    classPerformance: classPerf.data ? classPerf.data.map(mapClassPerformance) : null,
    subjectPerformance: subjPerf.data ? subjPerf.data.map(mapSubjectPerformance) : null,
    academicTrends: trends.data ? trends.data.map(mapAcademicTrend) : null,
    dailyCollections: daily.data ? mapDailyCollections(daily.data) : null,
    attendanceOutliers: outliers.data ? mapAttendanceOutliers(outliers.data) : null,
    arrearsByClass: arrears.data ? mapArrearsByClass(arrears.data) : null,
    paymentMethodMix: methodMix.data ? mapPaymentMethodMix(methodMix.data) : null,
    monthlyCollections: finance.data
      ? finance.data.map((p) => ({
          label: p.month.split(' ')[0] ?? p.month,
          amount: pesewasToCedis(p.collected_pesewas),
          billed: pesewasToCedis(p.billed_pesewas),
        }))
      : null,
  };
}

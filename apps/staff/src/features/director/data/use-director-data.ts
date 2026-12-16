import { useQuery } from '@tanstack/react-query';
import {
  academicOverview,
  approvalsQueue,
  auditFeed,
  directorKpis,
  financeSeries,
  listNotifications,
  type AcademicOverviewRow,
  type ApprovalQueueItem,
  type AuditFeedItem,
  type FinanceSeriesPoint,
} from '@edutrack/api-client';
import { useActiveSchool } from '../../../lib/active-school';
import type {
  ApprovalCategory,
  ApprovalRequest,
  ApprovalSourceRef,
  AuditCategory,
  AuditLogEntry,
  NotificationItem,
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
};

const QUEUE_DEPARTMENT: Record<string, string> = {
  adjustments: 'Finance',
  refunds: 'Finance',
  payments: 'Finance',
  mark_corrections: 'Academics',
  mark_sheets: 'Academics',
};

const REF_KIND_MAP: Record<string, ApprovalSourceRef['kind']> = {
  adjustments: 'adjustment',
  refunds: 'refund',
  payments: 'payment',
  mark_corrections: 'mark_correction',
  mark_sheets: 'mark_sheet',
};

export function mapQueueItem(item: ApprovalQueueItem): ApprovalRequest {
  const kind = REF_KIND_MAP[item.ref_kind] ?? 'adjustment';
  const finance = kind === 'adjustment' || kind === 'refund' || kind === 'payment';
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
}

export function useDirectorData(): LiveDirectorData {
  const schoolId = useActiveSchool((s) => s.schoolId);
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
    enabled,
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
  };
}

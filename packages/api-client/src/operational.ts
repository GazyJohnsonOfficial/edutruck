import { getSupabase } from './supabase';
import { toAppError } from './errors';
import type { ApprovalDecision } from './director';

// Operational modules (migration 0010): expenses, budgets, delegations,
// notices, report schedules, export log, admin change requests, staff directory.

export interface ExpenseRow {
  id: string;
  school_id: string;
  cost_center: string;
  vendor: string | null;
  description: string;
  amount_pesewas: number;
  spent_on: string;
  status: 'pending' | 'approved' | 'rejected' | 'settled';
  requested_by: string;
  approved_by: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface BudgetLineRow {
  id: string;
  school_id: string;
  term_id: string | null;
  cost_center: string;
  approved_pesewas: number;
  created_at: string;
}

export interface BudgetVsActualRow {
  cost_center: string;
  budget_pesewas: number;
  actual_pesewas: number;
}

export interface DelegationRow {
  id: string;
  school_id: string;
  delegator_membership_id: string;
  delegate_membership_id: string;
  starts_on: string;
  ends_on: string;
  scope: string;
  reason: string;
  status: 'scheduled' | 'active' | 'ended' | 'revoked';
  created_by: string;
  revoked_at: string | null;
  created_at: string;
}

export interface SchoolNoticeRow {
  id: string;
  school_id: string;
  audience: 'parents' | 'staff' | 'all';
  subject: string;
  body: string;
  recipient_count: number;
  created_by: string;
  sent_at: string;
}

export interface ReportScheduleRow {
  id: string;
  school_id: string;
  report_key: string;
  cadence: 'weekly' | 'monthly' | 'end_of_term' | 'paused';
  recipients: string[];
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ExportLogRow {
  id: string;
  school_id: string;
  report_key: string;
  format: 'csv' | 'pdf' | 'xlsx';
  sensitive: boolean;
  filters: Record<string, unknown>;
  exported_by: string;
  created_at: string;
}

export interface ChangeRequestRow {
  id: string;
  school_id: string;
  area: string;
  details: string;
  status: 'pending' | 'resolved' | 'rejected';
  requested_by: string;
  resolved_by: string | null;
  resolution_note: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface StaffDirectoryEntry {
  membership_id: string;
  user_id: string;
  full_name: string;
  email: string | null;
  status: string;
  roles: string[];
}

// ---------------------------------------------------------------------------
// Expenses & budgets
// ---------------------------------------------------------------------------

export async function listExpenses(schoolId: string): Promise<ExpenseRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('expenses')
    .select('*')
    .eq('school_id', schoolId)
    .order('spent_on', { ascending: false })
    .limit(200);
  if (error) throw toAppError(error);
  return (data ?? []) as ExpenseRow[];
}

export async function decideExpense(id: string, decision: ApprovalDecision) {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('decide_expense', {
    p_expense: id,
    p_decision: decision,
  });
  if (error) throw toAppError(error);
}

export async function listBudgetLines(schoolId: string): Promise<BudgetLineRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('budget_lines')
    .select('*')
    .eq('school_id', schoolId)
    .order('cost_center');
  if (error) throw toAppError(error);
  return (data ?? []) as BudgetLineRow[];
}

export async function budgetVsActual(schoolId: string): Promise<BudgetVsActualRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('budget_vs_actual', { p_school: schoolId });
  if (error) throw toAppError(error);
  return (data ?? []) as BudgetVsActualRow[];
}

// ---------------------------------------------------------------------------
// Delegations
// ---------------------------------------------------------------------------

export async function listDelegations(schoolId: string): Promise<DelegationRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('approval_delegations')
    .select('*')
    .eq('school_id', schoolId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw toAppError(error);
  return (data ?? []) as DelegationRow[];
}

export async function createDelegation(input: {
  delegateMembershipId: string;
  startsOn: string;
  endsOn: string;
  scope: string;
  reason: string;
}): Promise<string> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('create_delegation', {
    p_delegate_membership: input.delegateMembershipId,
    p_starts: input.startsOn,
    p_ends: input.endsOn,
    p_scope: input.scope,
    p_reason: input.reason,
  });
  if (error) throw toAppError(error);
  return data as string;
}

export async function revokeDelegation(id: string) {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('revoke_delegation', { p_delegation: id });
  if (error) throw toAppError(error);
}

// ---------------------------------------------------------------------------
// Notices
// ---------------------------------------------------------------------------

export async function listNotices(schoolId: string): Promise<SchoolNoticeRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('school_notices')
    .select('*')
    .eq('school_id', schoolId)
    .order('sent_at', { ascending: false })
    .limit(100);
  if (error) throw toAppError(error);
  return (data ?? []) as SchoolNoticeRow[];
}

export async function sendNotice(input: {
  audience: 'parents' | 'staff' | 'all';
  subject: string;
  body: string;
}): Promise<string> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('send_notice', {
    p_audience: input.audience,
    p_subject: input.subject,
    p_body: input.body,
  });
  if (error) throw toAppError(error);
  return data as string;
}

// ---------------------------------------------------------------------------
// Report schedules & export log
// ---------------------------------------------------------------------------

export async function listReportSchedules(schoolId: string): Promise<ReportScheduleRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('report_schedules')
    .select('*')
    .eq('school_id', schoolId)
    .order('report_key');
  if (error) throw toAppError(error);
  return (data ?? []) as ReportScheduleRow[];
}

export async function upsertReportSchedule(input: {
  schoolId: string;
  reportKey: string;
  cadence: 'weekly' | 'monthly' | 'end_of_term' | 'paused';
  recipients: string[];
}) {
  const supabase = getSupabase();
  const { error } = await supabase.from('report_schedules').upsert(
    {
      school_id: input.schoolId,
      report_key: input.reportKey,
      cadence: input.cadence,
      recipients: input.recipients,
    },
    { onConflict: 'school_id,report_key' },
  );
  if (error) throw toAppError(error);
}

export async function listExportLog(schoolId: string): Promise<ExportLogRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('export_log')
    .select('*')
    .eq('school_id', schoolId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw toAppError(error);
  return (data ?? []) as ExportLogRow[];
}

export async function logReportExport(input: {
  schoolId: string;
  reportKey: string;
  format: 'csv' | 'pdf' | 'xlsx';
  sensitive: boolean;
  filters?: Record<string, unknown>;
}): Promise<string> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('log_report_export', {
    p_school: input.schoolId,
    p_report_key: input.reportKey,
    p_format: input.format,
    p_sensitive: input.sensitive,
    p_filters: input.filters ?? {},
  });
  if (error) throw toAppError(error);
  return data as string;
}

// ---------------------------------------------------------------------------
// Admin change requests
// ---------------------------------------------------------------------------

export async function listChangeRequests(schoolId: string): Promise<ChangeRequestRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('admin_change_requests')
    .select('*')
    .eq('school_id', schoolId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw toAppError(error);
  return (data ?? []) as ChangeRequestRow[];
}

export async function createChangeRequest(input: {
  schoolId: string;
  area: string;
  details: string;
}) {
  const supabase = getSupabase();
  const { error } = await supabase.from('admin_change_requests').insert({
    school_id: input.schoolId,
    area: input.area,
    details: input.details,
  });
  if (error) throw toAppError(error);
}

export async function resolveChangeRequest(
  id: string,
  decision: 'resolved' | 'rejected',
  note?: string,
) {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('resolve_change_request', {
    p_request: id,
    p_decision: decision,
    p_note: note ?? null,
  });
  if (error) throw toAppError(error);
}

// ---------------------------------------------------------------------------
// Leave requests
// ---------------------------------------------------------------------------

export interface LeaveRequestRow {
  id: string;
  school_id: string;
  membership_id: string;
  starts_on: string;
  ends_on: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  requested_by: string;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
}

export async function listLeaveRequests(schoolId: string): Promise<LeaveRequestRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('leave_requests')
    .select('*')
    .eq('school_id', schoolId)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw toAppError(error);
  return (data ?? []) as LeaveRequestRow[];
}

export async function decideLeave(id: string, decision: 'approved' | 'rejected', note?: string) {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('decide_leave', {
    p_leave: id,
    p_decision: decision,
    p_note: note ?? null,
  });
  if (error) throw toAppError(error);
}

// ---------------------------------------------------------------------------
// Cashier sessions & daily reconciliations
// ---------------------------------------------------------------------------

export interface CashierSessionRow {
  id: string;
  school_id: string;
  kind: 'fees' | 'store';
  cashier_membership_id: string;
  opened_at: string;
  opening_float_pesewas: number;
  closed_at: string | null;
  counted_cash_pesewas: number | null;
  expected_cash_pesewas: number | null;
  variance_pesewas: number | null;
  explanation: string | null;
  signed_off_by: string | null;
  status: 'open' | 'closed';
  created_at: string;
}

export interface DailyReconciliationRow {
  id: string;
  school_id: string;
  business_date: string;
  cashier_session_id: string | null;
  expected_pesewas: number;
  counted_pesewas: number;
  variance_pesewas: number;
  explanation: string | null;
  signed_off_by: string | null;
  status: 'open' | 'signed_off' | 'reopened';
  created_at: string;
}

export async function listCashierSessions(schoolId: string): Promise<CashierSessionRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('cashier_sessions')
    .select('*')
    .eq('school_id', schoolId)
    .order('opened_at', { ascending: false })
    .limit(60);
  if (error) throw toAppError(error);
  return (data ?? []) as CashierSessionRow[];
}

export async function listReconciliations(schoolId: string): Promise<DailyReconciliationRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('daily_reconciliations')
    .select('*')
    .eq('school_id', schoolId)
    .order('business_date', { ascending: false })
    .limit(60);
  if (error) throw toAppError(error);
  return (data ?? []) as DailyReconciliationRow[];
}

// ---------------------------------------------------------------------------
// Staff directory
// ---------------------------------------------------------------------------

export async function staffDirectory(schoolId: string): Promise<StaffDirectoryEntry[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('staff_directory', { p_school: schoolId });
  if (error) throw toAppError(error);
  return (data ?? []) as StaffDirectoryEntry[];
}

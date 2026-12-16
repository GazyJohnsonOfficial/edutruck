import { getSupabase } from './supabase';
import { toAppError } from './errors';

// Return shapes mirror supabase/migrations/0007_director_overview.sql.
// Database is `any` until generated types exist, so these interfaces are the
// contract — keep them in sync with the migration.

export interface DirectorKpis {
  students_active: number;
  enrolments_current: number;
  classes_count: number;
  staff_count: number;
  academic_year: string | null;
  current_term: string | null;
  fees_billed_pesewas: number;
  fees_collected_pesewas: number;
  fees_arrears_pesewas: number;
  pending_approvals: number;
  pending_marks_sheets: number;
  attendance_rate_today: number | null;
  audit_events_24h: number;
}

export interface ApprovalQueueItem {
  id: string;
  category: string;
  title: string;
  amount_pesewas: number | null;
  created_at: string;
  permission: string;
  ref_kind: string;
  ref_id: string;
  requested_by_name: string | null;
}

export interface AuditFeedItem {
  id: string;
  at: string;
  action: string;
  table_name: string;
  record_id: string | null;
  old_data: unknown;
  new_data: unknown;
  reason: string | null;
  meta: unknown;
  actor_name: string | null;
}

export interface FinanceSeriesPoint {
  month: string;
  billed_pesewas: number;
  collected_pesewas: number;
}

export interface AcademicOverviewRow {
  class_name: string;
  stream: string;
  enrolment: number;
  subjects: number;
  sheets_done: number;
  sheets_total: number;
  report_cards_published: number;
}

export async function directorKpis(schoolId: string): Promise<DirectorKpis> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('director_kpis', { p_school: schoolId });
  if (error) throw toAppError(error);
  return data as DirectorKpis;
}

export async function approvalsQueue(schoolId: string): Promise<ApprovalQueueItem[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('approvals_queue', { p_school: schoolId });
  if (error) throw toAppError(error);
  return (data ?? []) as ApprovalQueueItem[];
}

export async function auditFeed(
  schoolId: string,
  opts: { limit?: number; table?: string; search?: string } = {},
): Promise<AuditFeedItem[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('audit_feed', {
    p_school: schoolId,
    p_limit: opts.limit ?? 50,
    p_table: opts.table ?? null,
    p_search: opts.search ?? null,
  });
  if (error) throw toAppError(error);
  return (data ?? []) as AuditFeedItem[];
}

export async function financeSeries(
  schoolId: string,
  months = 12,
): Promise<FinanceSeriesPoint[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('finance_series', {
    p_school: schoolId,
    p_months: months,
  });
  if (error) throw toAppError(error);
  return (data ?? []) as FinanceSeriesPoint[];
}

export async function academicOverview(schoolId: string): Promise<AcademicOverviewRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('academic_overview', { p_school: schoolId });
  if (error) throw toAppError(error);
  return (data ?? []) as AcademicOverviewRow[];
}

// ---------------------------------------------------------------------------
// Deeper read models (migration 0009)
// ---------------------------------------------------------------------------

export interface ClassPerformanceRow {
  class_id: string;
  class_name: string;
  grade_lead: string;
  students: number;
  mean_score: number;
  prev_term_score: number;
  rank: number;
  attendance_rate: number;
  report_status: 'Published' | 'Ready for Release' | 'Missing Marks';
  missing_subjects: string[];
  arrears_amount_pesewas: number;
}

export interface SubjectPerformanceRow {
  subject: string;
  department: string;
  term_avg: number | null;
  prev_avg: number | null;
  pass_rate: number | null;
}

export interface AcademicTrendRow {
  term_label: string;
  starts_on: string;
  school_mean: number | null;
  pass_rate: number | null;
  attendance_rate: number | null;
}

export interface DailyCollectionRow {
  date: string;
  label: string;
  collected_pesewas: number;
  payment_count: number;
}

export interface AttendanceOutlierRow {
  class_name: string;
  total: number;
  attended: number;
  rate: number | null;
  target_pct: number | null;
}

export interface ArrearsByClassRow {
  class_name: string;
  arrears_pesewas: number;
}

export interface PaymentMethodMixRow {
  method: string;
  total_pesewas: number;
  share_pct: number | null;
}

export async function classPerformance(schoolId: string): Promise<ClassPerformanceRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('class_performance', { p_school: schoolId });
  if (error) throw toAppError(error);
  return (data ?? []) as ClassPerformanceRow[];
}

export async function subjectPerformance(schoolId: string): Promise<SubjectPerformanceRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('subject_performance', { p_school: schoolId });
  if (error) throw toAppError(error);
  return (data ?? []) as SubjectPerformanceRow[];
}

export async function academicTrends(schoolId: string): Promise<AcademicTrendRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('academic_trends', { p_school: schoolId });
  if (error) throw toAppError(error);
  return (data ?? []) as AcademicTrendRow[];
}

export async function dailyCollections(
  schoolId: string,
  days = 7,
): Promise<DailyCollectionRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('daily_collections', {
    p_school: schoolId,
    p_days: days,
  });
  if (error) throw toAppError(error);
  return (data ?? []) as DailyCollectionRow[];
}

export async function attendanceOutliers(schoolId: string): Promise<AttendanceOutlierRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('attendance_outliers', { p_school: schoolId });
  if (error) throw toAppError(error);
  return (data ?? []) as AttendanceOutlierRow[];
}

export async function arrearsByClass(schoolId: string): Promise<ArrearsByClassRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('arrears_by_class', { p_school: schoolId });
  if (error) throw toAppError(error);
  return (data ?? []) as ArrearsByClassRow[];
}

export async function paymentMethodMix(schoolId: string): Promise<PaymentMethodMixRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('payment_method_mix', { p_school: schoolId });
  if (error) throw toAppError(error);
  return (data ?? []) as PaymentMethodMixRow[];
}

// ---------------------------------------------------------------------------
// Approval decisions (migration 0008). Each RPC re-checks permission, status
// and separation of duties server-side; errors surface via toAppError.
// ---------------------------------------------------------------------------

export type ApprovalDecision = 'approved' | 'rejected';

export async function decideAdjustment(id: string, decision: ApprovalDecision) {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('decide_adjustment', {
    p_adjustment: id,
    p_decision: decision,
  });
  if (error) throw toAppError(error);
}

export async function decideRefund(id: string, decision: ApprovalDecision) {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('decide_refund', {
    p_refund: id,
    p_decision: decision,
  });
  if (error) throw toAppError(error);
}

export async function decideMarkCorrection(id: string, decision: ApprovalDecision) {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('decide_mark_correction', {
    p_correction: id,
    p_decision: decision,
  });
  if (error) throw toAppError(error);
}

export async function verifyPayment(id: string) {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('verify_payment', { p_payment: id });
  if (error) throw toAppError(error);
}

export async function rejectPayment(id: string, reason?: string) {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('reject_payment', {
    p_payment: id,
    p_reason: reason ?? null,
  });
  if (error) throw toAppError(error);
}

export async function reviewMarkSheet(id: string, decision: 'approved' | 'returned', comment?: string) {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('review_mark_sheet', {
    p_sheet: id,
    p_decision: decision,
    p_comment: comment ?? null,
  });
  if (error) throw toAppError(error);
}

// ---------------------------------------------------------------------------
// Notifications (per-user; RLS scopes to auth.uid()).
// ---------------------------------------------------------------------------

export interface AppNotification {
  id: string;
  school_id: string;
  type: string;
  title: string;
  body: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}

export async function listNotifications(limit = 30): Promise<AppNotification[]> {
  const supabase = getSupabase();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw toAppError(userError);
  const { data, error } = await supabase
    .from('notifications')
    .select('id, school_id, type, title, body, data, read_at, created_at')
    .eq('user_id', userData.user.id)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw toAppError(error);
  return (data ?? []) as AppNotification[];
}

export async function markNotificationRead(id: string) {
  const supabase = getSupabase();
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw toAppError(error);
}

export async function deleteNotification(id: string) {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('delete_notification', { p_id: id });
  if (error) throw toAppError(error);
}

export async function clearReadNotifications(): Promise<number> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('clear_read_notifications');
  if (error) throw toAppError(error);
  return (data as number) ?? 0;
}

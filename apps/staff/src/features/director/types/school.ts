export type TopNavTab =
  | 'Executive'
  | 'Academic'
  | 'Finance'
  | 'Operations'
  | 'Governance'
  | 'Account'
  | 'SchoolSettings'
  | 'Notifications';

export type GovernanceSubTab =
  | 'Approvals'
  | 'Audit'
  | 'Communications'
  | 'Reports'
  | 'Roles';

export type CurrencyCode = 'GHS';
export type TimeframeOption = 'This Term' | 'Last Month' | 'This Week' | 'Academic Year';
export type ChartPeriodOption = 'This Term' | 'Academic Year' | 'Last Year';
export type LanguageCode = 'EN' | 'ES' | 'FR' | 'DE';

export interface MonthlyCollection {
  label: string;
  collected: number; // in thousands
  academicAvg: number; // percentage 0-100
}

export type ApprovalCategory =
  | 'Refund'
  | 'Purchase'
  | 'Payroll'
  | 'Fee Structure'
  | 'Period Closing'
  | 'Admissions'
  | 'Discount'
  | 'Reconciliation'
  | 'Result Override'
  | 'Payment Verification'
  | 'Mark Correction'
  | 'Marks Review'
  | 'Expense';

/** Backend row a live approval item decides; absent on bundled preview items. */
export interface ApprovalSourceRef {
  kind: 'adjustment' | 'refund' | 'payment' | 'mark_correction' | 'mark_sheet' | 'expense';
  id: string;
}

export type DelegationScope =
  | 'All Approvals'
  | 'Routine & Medium Risk'
  | 'Finance & Refunds Only'
  | 'Academic & Leave Only'
  | 'Item';

export type DelegationStatus = 'Active' | 'Scheduled' | 'Ended' | 'Revoked';

export interface ApprovalDelegation {
  id: string;
  delegator: string;
  delegateName: string;
  delegateRole: string;
  startDate: string;
  endDate: string;
  scope: DelegationScope;
  reason: string;
  status: DelegationStatus;
  createdAt: string;
  itemKind?: string | undefined;
  itemId?: string | undefined;
  itemTitle?: string | undefined;
}

export interface DelegationLogEntry {
  id: string;
  action: 'Delegation Created' | 'Item Delegated' | 'Delegation Revoked' | 'Delegation Reclaimed';
  actor: string;
  delegateName: string;
  dateRange: string;
  scopeOrItem: string;
  reason: string;
  loggedAt: string;
}

export interface ApprovalRequest {
  id: string;
  title: string;
  category: ApprovalCategory;
  requestedBy: string;
  department: string;
  amount: number | null;
  impactSummary: string;
  beforeState: string;
  afterState: string;
  riskLevel: 'High' | 'Medium' | 'Routine';
  submittedAt: string;
  status: 'Pending' | 'Approved' | 'Declined';
  requiresMfa: boolean;
  delegatedTo?: string | undefined;
  delegatedDates?: string | undefined;
  delegatedNote?: string | undefined;
  source?: ApprovalSourceRef | undefined;
}

export interface DiscountRefundEntry {
  id: string;
  type: 'Discount' | 'Refund';
  studentOrFamily: string;
  reason: string;
  amount: number;
  date: string;
  status: 'Approved' | 'Pending Sign-Off';
}

export type AuditCategory =
  | 'Approvals'
  | 'Finance'
  | 'Academic'
  | 'Staff'
  | 'Curriculum'
  | 'Exports'
  | 'Security';

export interface AuditLogEntry {
  id: string;
  who: string;
  role: string;
  what: string;
  category: AuditCategory;
  when: string;
  before: string;
  after: string;
  unusual: boolean;
  alertNote?: string;
}

export interface ClassPerformance {
  id: string;
  classId?: string | undefined;
  className: string;
  gradeLead: string;
  students: number;
  meanScore: number;
  prevTermScore: number;
  rank: number;
  attendanceRate: number;
  reportStatus: 'Published' | 'Ready for Release' | 'Missing Marks';
  missingSubjects: string[];
  arrearsAmount: number;
}

export interface SubjectPerformance {
  subject: string;
  department: string;
  termAvg: number;
  prevAvg: number;
  passRate: number;
}

export interface ExpenseEntry {
  id: string;
  title: string;
  vendor: string;
  category: string;
  amount: number;
  date: string;
  status: 'Settled' | 'Pending Approval';
}

export interface BudgetLine {
  id: string;
  category: string;
  allocated: number;
  spent: number;
  color: string;
}

export type DepartmentName = 'Science' | 'Arts' | 'Athletics' | 'Administration';

export interface DepartmentBudgetStat {
  department: string;
  budget: number;
  actual: number;
  lead: string;
  note: string;
}

export interface CashierSession {
  id: string;
  cashier: string;
  desk: string;
  shiftDate: string;
  collectedCash: number;
  collectedDigital: number;
  variance: number;
  status: 'Balanced' | 'Variance Flagged';
}

export interface StaffMemberOverview {
  id: string;
  name: string;
  department: string;
  role: string;
  attendanceToday: 'Present' | 'On Leave' | 'Absent';
  appraisalStatus: 'Completed' | 'In Review' | 'Overdue';
  contractExpiry: string;
  expiringSoon: boolean;
  monthlyPayroll: number;
}

export interface LeaveRequestItem {
  id: string;
  staffName: string;
  department: string;
  dates: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Declined';
}

export interface AcademicProgramOverview {
  id: string;
  programId?: string | undefined;
  reviewId?: string | undefined;
  divisionName: string;
  code: string;
  departmentHead: string;
  category: 'STEM & Labs' | 'Exam Cohort' | 'Humanities' | 'Computing & Math';
  syllabusCoveragePct: number;
  moderationTargetPct: number;
  passBenchmarkPct: number;
  grantAllocation: number;
  moderationStatus: 'Verified' | 'Pending Sign-Off' | 'Follow-Up Due';
  flaggedGap: string;
}

export interface SchoolNotice {
  id: string;
  audience: 'All Parents' | 'All Staff' | 'Parents & Staff';
  subject: string;
  body: string;
  sentBy: string;
  sentAt: string;
  recipientsCount: number;
}

export interface ReadyReport {
  id: string;
  /** Stable report key used by report_schedules / export_log. */
  key?: string;
  title: string;
  category: 'Results' | 'Fees' | 'Aged Arrears' | 'Attendance' | 'Staff' | 'Curriculum';
  description: string;
  lastGenerated: string;
  sensitive: boolean;
  scheduleFrequency: 'None' | 'Weekly' | 'Monthly' | 'End of Term';
  scheduledRecipient: string;
}

export interface ExportLogRecord {
  id: string;
  reportTitle: string;
  exportedBy: string;
  exportedAt: string;
  format: 'CSV';
  sensitive: boolean;
}

export interface SchoolRoleDefinition {
  id: string;
  roleName: string;
  holders: string[];
  holderCount: number;
  scope: string;
  permissions: string[];
  restrictions: string;
}

export interface AdminChangeRequest {
  id: string;
  targetArea: 'Roles & Access' | 'School Settings';
  summary: string;
  submittedAt: string;
  status: 'Sent to Administrator';
}

export interface SchoolSettingsSnapshot {
  schoolName: string;
  motto: string;
  academicYear: string;
  currentTerm: string;
  termDates: string;
  nextHoliday: string;
  attendanceTargetPct: number;
  gradingScheme: { grade: string; range: string; remark: string }[];
  feePolicy: {
    gracePeriodDays: number | null;
    latePenaltyPct: number | null;
    siblingDiscountPct: number | null;
    bursarDailyCashLimit: number | null;
  };
  branding: {
    primaryColor: string | null;
    accentColor: string | null;
    crestLabel: string | null;
  };
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  unread: boolean;
  category: 'Approvals' | 'Security' | 'Academic' | 'Finance';
}

export interface DirectorProfile {
  fullName: string;
  roleTitle: string;
  email: string;
  phone: string;
  campus: string;
  schoolName: string;
  registrationId: string;
  mfaMethod: string;
  mfaLastVerified: string;
}

export interface ActiveSession {
  id: string;
  device: string;
  location: string;
  lastSeen: string;
  current: boolean;
}

export type BentoWidgetId =
  | 'fees-overview'
  | 'school-pulse'
  | 'collections-trends'
  | 'pending-approvals'
  | 'recent-audit'
  | 'operations-snapshot';

export type BentoWidgetSpan = 'half' | 'wide' | 'narrow' | 'full';

export interface BentoWidgetConfig {
  id: BentoWidgetId;
  label: string;
  visible: boolean;
  span: BentoWidgetSpan;
}

export const DEFAULT_BENTO_LAYOUT: BentoWidgetConfig[] = [
  { id: 'fees-overview', label: 'Fees Billed vs Collected & Arrears', visible: true, span: 'half' },
  { id: 'school-pulse', label: 'School KPIs & Executive Brief', visible: true, span: 'half' },
  { id: 'collections-trends', label: 'Collections & Academic Trends', visible: true, span: 'half' },
  { id: 'pending-approvals', label: 'Pending Director Approvals', visible: true, span: 'half' },
  { id: 'recent-audit', label: 'Audit Trail & Unusual Alerts', visible: true, span: 'wide' },
  { id: 'operations-snapshot', label: 'Staff, Curriculum & Petty Cash', visible: true, span: 'narrow' },
];

export const LAYOUT_PRESETS: {
  id: string;
  name: string;
  widgets: BentoWidgetConfig[];
}[] = [
  {
    id: 'classic',
    name: 'Director Classic',
    widgets: DEFAULT_BENTO_LAYOUT,
  },
  {
    id: 'risk-first',
    name: 'Approvals & Risk First',
    widgets: [
      { id: 'pending-approvals', label: 'Pending Director Approvals', visible: true, span: 'half' },
      { id: 'school-pulse', label: 'School KPIs & Executive Brief', visible: true, span: 'half' },
      { id: 'recent-audit', label: 'Audit Trail & Unusual Alerts', visible: true, span: 'wide' },
      { id: 'operations-snapshot', label: 'Staff, Curriculum & Petty Cash', visible: true, span: 'narrow' },
      { id: 'fees-overview', label: 'Fees Billed vs Collected & Arrears', visible: true, span: 'half' },
      { id: 'collections-trends', label: 'Collections & Academic Trends', visible: true, span: 'half' },
    ],
  },
  {
    id: 'board-brief',
    name: 'Board Briefing',
    widgets: [
      { id: 'fees-overview', label: 'Fees Billed vs Collected & Arrears', visible: true, span: 'half' },
      { id: 'school-pulse', label: 'School KPIs & Executive Brief', visible: true, span: 'half' },
      { id: 'collections-trends', label: 'Collections & Academic Trends', visible: true, span: 'wide' },
      { id: 'operations-snapshot', label: 'Staff, Curriculum & Petty Cash', visible: true, span: 'narrow' },
      { id: 'pending-approvals', label: 'Pending Director Approvals', visible: false, span: 'half' },
      { id: 'recent-audit', label: 'Audit Trail & Unusual Alerts', visible: false, span: 'wide' },
    ],
  },
];

export const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; rate: number; label: string }
> = {
  GHS: { symbol: 'GH₵', rate: 1, label: 'GHS' },
};

export interface DailyCollectionTrend {
  day: string;
  dateLabel: string;
  date?: string;
  collected: number;
  target: number;
  receipts: number;
  topChannel: string;
}

export interface AttendanceOutlier {
  id: string;
  groupName: string;
  groupType: 'Student Cohort' | 'Faculty Dept';
  lead: string;
  attendanceRate: number;
  benchmarkRate: number;
  flaggedCount: number;
  severity: 'High' | 'Moderate';
  primaryCause: string;
}

export const REPORT_CATALOG: ReadyReport[] = [
  {
    id: 'rep-1',
    key: 'results_summary',
    title: 'Academic Results Summary',
    category: 'Results',
    description: 'Class rankings, subject pass rates, term-on-term deltas, and pending marks.',
    lastGenerated: 'Never',
    sensitive: true,
    scheduleFrequency: 'None',
    scheduledRecipient: '',
  },
  {
    id: 'rep-2',
    key: 'fees_summary',
    title: 'Fees Billed vs Collected Summary',
    category: 'Fees',
    description: 'Daily, weekly, and term tuition receipts with payment method breakdown.',
    lastGenerated: 'Never',
    sensitive: true,
    scheduleFrequency: 'None',
    scheduledRecipient: '',
  },
  {
    id: 'rep-3',
    key: 'aged_arrears',
    title: 'Aged Fee Arrears by Class',
    category: 'Aged Arrears',
    description: '30/60/90+ day overdue tuition balances by grade and family account.',
    lastGenerated: 'Never',
    sensitive: true,
    scheduleFrequency: 'None',
    scheduledRecipient: '',
  },
  {
    id: 'rep-4',
    key: 'attendance_digest',
    title: 'Whole-School Attendance Digest',
    category: 'Attendance',
    description: 'Student and faculty attendance patterns, late arrivals, and approved leave.',
    lastGenerated: 'Never',
    sensitive: false,
    scheduleFrequency: 'None',
    scheduledRecipient: '',
  },
  {
    id: 'rep-5',
    key: 'staff_payroll',
    title: 'Staff Payroll & Contract Compliance',
    category: 'Staff',
    description: 'Monthly payroll totals, appraisal completion, and expiring staff contracts.',
    lastGenerated: 'Never',
    sensitive: true,
    scheduleFrequency: 'None',
    scheduledRecipient: '',
  },
  {
    id: 'rep-6',
    key: 'curriculum_pacing',
    title: 'Curriculum Pacing & Exam Moderation',
    category: 'Curriculum',
    description: 'Department syllabus completion, internal moderation sign-offs, and academic grant allocation.',
    lastGenerated: 'Never',
    sensitive: false,
    scheduleFrequency: 'None',
    scheduledRecipient: '',
  },
];

export function formatMoney(
  usdAmount: number,
  currency: CurrencyCode,
  options?: { decimals?: number; hidden?: boolean }
): string {
  const { symbol, rate } = CURRENCY_META[currency];
  const decimals = options?.decimals ?? 2;
  if (options?.hidden) {
    return `${symbol}•••,•••.${decimals > 0 ? '••' : ''}`;
  }
  const converted = usdAmount * rate;
  return `${symbol}${converted.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

/** Compact axis/bar label: GH₵0, GH₵850, GH₵12.4k, GH₵1.2M — never "0k". */
export function formatCompactMoney(amount: number, currency: CurrencyCode): string {
  const { symbol, rate } = CURRENCY_META[currency];
  const converted = Math.abs(amount) * rate;
  if (converted === 0) return `${symbol}0`;
  if (converted < 1000) {
    return `${symbol}${Math.round(converted).toLocaleString('en-US')}`;
  }
  if (converted < 1_000_000) {
    const k = converted / 1000;
    return `${symbol}${k >= 100 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, '')}k`;
  }
  const m = converted / 1_000_000;
  return `${symbol}${m >= 100 ? Math.round(m) : m.toFixed(1).replace(/\.0$/, '')}M`;
}

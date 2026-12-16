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
  gradingScheme: { grade: string; range: string; remark: string }[];
  feePolicy: {
    gracePeriodDays: number;
    latePenaltyPct: number;
    siblingDiscountPct: number;
    bursarDailyCashLimit: number;
  };
  branding: {
    primaryColor: string;
    accentColor: string;
    crestLabel: string;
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
  { id: 'operations-snapshot', label: 'Faculty, Curriculum & Petty Cash', visible: true, span: 'narrow' },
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
      { id: 'operations-snapshot', label: 'Faculty, Curriculum & Petty Cash', visible: true, span: 'narrow' },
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
      { id: 'operations-snapshot', label: 'Faculty, Curriculum & Petty Cash', visible: true, span: 'narrow' },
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

export const COLLECTIONS_GRANULARITY: Record<
  'Day' | 'Week' | 'Term',
  { label: string; amount: number; receipts: number }[]
> = {
  Day: [
    { label: 'Mon', amount: 11200, receipts: 28 },
    { label: 'Tue', amount: 15800, receipts: 39 },
    { label: 'Wed', amount: 9450, receipts: 22 },
    { label: 'Thu', amount: 18210, receipts: 44 },
    { label: 'Fri', amount: 14280, receipts: 34 },
  ],
  Week: [
    { label: 'Wk 1', amount: 92400, receipts: 196 },
    { label: 'Wk 2', amount: 74800, receipts: 162 },
    { label: 'Wk 3', amount: 51200, receipts: 118 },
    { label: 'Wk 4', amount: 61500, receipts: 135 },
    { label: 'Wk 5', amount: 68940, receipts: 149 },
  ],
  Term: [
    { label: 'Term 2 (25/26)', amount: 392400, receipts: 1140 },
    { label: 'Term 3 (25/26)', amount: 404100, receipts: 1178 },
    { label: 'Term 1 (26/27)', amount: 418250, receipts: 1212 },
  ],
};

export const ACADEMIC_TERM_TRENDS: {
  term: string;
  schoolMean: number;
  passRate: number;
  attendance: number;
}[] = [
  { term: 'Term 2 (2025/26)', schoolMean: 79.4, passRate: 91, attendance: 94.1 },
  { term: 'Term 3 (2025/26)', schoolMean: 80.9, passRate: 93, attendance: 94.9 },
  { term: 'Term 1 (Current)', schoolMean: 82.8, passRate: 95, attendance: 95.8 },
];

export const INITIAL_DISCOUNT_REFUNDS: DiscountRefundEntry[] = [
  {
    id: 'dr-1',
    type: 'Discount',
    studentOrFamily: 'Patel Family (3rd Sibling Waiver)',
    reason: '15% Sibling Policy Exception',
    amount: 1120,
    date: 'Dec 14, 2026',
    status: 'Pending Sign-Off',
  },
  {
    id: 'dr-2',
    type: 'Refund',
    studentOrFamily: 'Mensah Family (Grade 10 Withdrawal)',
    reason: 'Pro-rata Term 1 tuition + boarding deposit',
    amount: 2450,
    date: 'Dec 15, 2026',
    status: 'Pending Sign-Off',
  },
  {
    id: 'dr-3',
    type: 'Discount',
    studentOrFamily: 'Okonkwo Merit Scholarship',
    reason: '25% Academic Honors Bursary',
    amount: 1850,
    date: 'Dec 08, 2026',
    status: 'Approved',
  },
  {
    id: 'dr-4',
    type: 'Refund',
    studentOrFamily: 'Lin Transport Overpayment',
    reason: 'Duplicate bus levy reversal',
    amount: 420,
    date: 'Dec 04, 2026',
    status: 'Approved',
  },
];

export const AUTHORIZED_DELEGATES: { name: string; role: string }[] = [
  { name: 'Dr. H. Osei', role: 'Principal / Academic Dean' },
  { name: 'M. Vance', role: 'School Bursar' },
  { name: 'P. Nair', role: 'Registrar & Admissions Lead' },
  { name: 'R. Takahashi', role: 'Board Audit Vice-Chair' },
];

export const INITIAL_DELEGATIONS: ApprovalDelegation[] = [
  {
    id: 'del-hist-1',
    delegator: 'Dr. Elena Mercer',
    delegateName: 'Dr. H. Osei',
    delegateRole: 'Principal / Academic Dean',
    startDate: '2026-11-12',
    endDate: '2026-11-15',
    scope: 'Routine & Medium Risk',
    reason: 'National Independent Schools Governance Conference',
    status: 'Ended',
    createdAt: 'Nov 10, 2026',
  },
];

export const INITIAL_DELEGATION_LOGS: DelegationLogEntry[] = [
  {
    id: 'dlog-1',
    action: 'Delegation Created',
    actor: 'Dr. Elena Mercer',
    delegateName: 'Dr. H. Osei (Principal)',
    dateRange: '2026-11-12 → 2026-11-15',
    scopeOrItem: 'Routine & Medium Risk',
    reason: 'National Independent Schools Governance Conference',
    loggedAt: 'Nov 10, 2026 · 04:15 PM',
  },
  {
    id: 'dlog-2',
    action: 'Item Delegated',
    actor: 'Dr. Elena Mercer',
    delegateName: 'M. Vance (School Bursar)',
    dateRange: '2026-11-13 → 2026-11-15',
    scopeOrItem: 'Daily Bank & Cashier Reconciliation Sign-Off',
    reason: 'Delegated daily shift attestation while travelling',
    loggedAt: 'Nov 13, 2026 · 08:30 AM',
  },
];

export const COLLECTIONS_BY_PERIOD: Record<ChartPeriodOption, MonthlyCollection[]> = {
  'This Term': [
    { label: 'Wk 1', collected: 92.4, academicAvg: 78 },
    { label: 'Wk 2', collected: 74.8, academicAvg: 80 },
    { label: 'Wk 3', collected: 51.2, academicAvg: 81 },
    { label: 'Wk 4', collected: 44.0, academicAvg: 82 },
    { label: 'Wk 5', collected: 38.6, academicAvg: 83 },
    { label: 'Wk 6', collected: 61.5, academicAvg: 84 },
    { label: 'Wk 7', collected: 28.4, academicAvg: 85 },
    { label: 'Wk 8', collected: 27.35, academicAvg: 86 },
  ],
  'Academic Year': [
    { label: 'Sep', collected: 142.0, academicAvg: 79 },
    { label: 'Oct', collected: 88.5, academicAvg: 81 },
    { label: 'Nov', collected: 64.2, academicAvg: 82 },
    { label: 'Dec', collected: 123.55, academicAvg: 85 },
    { label: 'Jan', collected: 158.0, academicAvg: 84 },
    { label: 'Feb', collected: 94.4, academicAvg: 86 },
    { label: 'Mar', collected: 76.2, academicAvg: 87 },
    { label: 'Apr', collected: 112.8, academicAvg: 88 },
  ],
  'Last Year': [
    { label: 'Sep', collected: 128.4, academicAvg: 76 },
    { label: 'Oct', collected: 76.0, academicAvg: 77 },
    { label: 'Nov', collected: 58.9, academicAvg: 78 },
    { label: 'Dec', collected: 109.2, academicAvg: 80 },
    { label: 'Jan', collected: 136.5, academicAvg: 81 },
    { label: 'Feb', collected: 82.1, academicAvg: 82 },
    { label: 'Mar', collected: 69.5, academicAvg: 83 },
    { label: 'Apr', collected: 98.4, academicAvg: 84 },
  ],
};

export const TIMEFRAME_METRICS: Record<
  TimeframeOption,
  {
    enrolment: number;
    enrolmentDelta: string;
    attendanceRate: number;
    attendanceDelta: string;
    feesBilled: number;
    feesCollected: number;
    arrears: number;
    expenses: number;
    budget: number;
    staffCount: number;
  }
> = {
  'This Term': {
    enrolment: 1284,
    enrolmentDelta: '+3.4%',
    attendanceRate: 95.8,
    attendanceDelta: '+0.6%',
    feesBilled: 485000,
    feesCollected: 418250,
    arrears: 66750,
    expenses: 194200,
    budget: 240000,
    staffCount: 94,
  },
  'Last Month': {
    enrolment: 1279,
    enrolmentDelta: '+2.9%',
    attendanceRate: 94.9,
    attendanceDelta: '-0.3%',
    feesBilled: 162000,
    feesCollected: 141800,
    arrears: 20200,
    expenses: 68400,
    budget: 80000,
    staffCount: 93,
  },
  'This Week': {
    enrolment: 1284,
    enrolmentDelta: '+0.2%',
    attendanceRate: 96.2,
    attendanceDelta: '+0.9%',
    feesBilled: 34500,
    feesCollected: 29840,
    arrears: 4660,
    expenses: 16250,
    budget: 20000,
    staffCount: 94,
  },
  'Academic Year': {
    enrolment: 1284,
    enrolmentDelta: '+6.8%',
    attendanceRate: 95.4,
    attendanceDelta: '+1.2%',
    feesBilled: 1420000,
    feesCollected: 1268400,
    arrears: 151600,
    expenses: 584600,
    budget: 720000,
    staffCount: 94,
  },
};

export const INITIAL_APPROVALS: ApprovalRequest[] = [
  {
    id: 'apr-101',
    title: 'December Staff Payroll Run',
    category: 'Payroll',
    requestedBy: 'M. Vance (Bursar)',
    department: 'Finance & HR',
    amount: 86400,
    impactSummary: '94 full-time & contract staff net disbursement',
    beforeState: 'Draft batch #PR-2026-12 verified by HR',
    afterState: 'Approved for bank release on Dec 20',
    riskLevel: 'High',
    submittedAt: '2h ago',
    status: 'Pending',
    requiresMfa: true,
  },
  {
    id: 'apr-102',
    title: 'Chemistry & Robotics Lab Equipment (PO #884)',
    category: 'Purchase',
    requestedBy: 'Dr. H. Osei (Dean)',
    department: 'STEM & Labs',
    amount: 14800,
    impactSummary: 'Exceeds GH₵2,500 procurement threshold',
    beforeState: 'STEM Capital line: GH₵22,000 unspent',
    afterState: 'Commit GH₵14,800; remaining GH₵7,200',
    riskLevel: 'High',
    submittedAt: '4h ago',
    status: 'Pending',
    requiresMfa: true,
  },
  {
    id: 'apr-103',
    title: 'Tuition Refund — Mensah Withdrawal',
    category: 'Refund',
    requestedBy: 'C. Alvarez (Bursar Desk)',
    department: 'Student Billing',
    amount: 2450,
    impactSummary: 'Pro-rata Term 1 tuition + boarding deposit',
    beforeState: 'Account balance: GH₵2,450 credit',
    afterState: 'Refunded via bank transfer; balance GH₵0',
    riskLevel: 'High',
    submittedAt: '6h ago',
    status: 'Pending',
    requiresMfa: true,
  },
  {
    id: 'apr-109',
    title: 'Term 1 Academic & Fee Period Closing',
    category: 'Period Closing',
    requestedBy: 'M. Vance (Bursar)',
    department: 'Bursary & Registrar',
    amount: 418250,
    impactSummary: 'Lock Term 1 ledgers, carry forward GH₵66,750 arrears to Term 2',
    beforeState: 'Term 1 Ledger: Open for Adjustments',
    afterState: 'Term 1 Period Closed & Archived',
    riskLevel: 'High',
    submittedAt: '5h ago',
    status: 'Pending',
    requiresMfa: true,
  },
  {
    id: 'apr-104',
    title: 'Admissions Cohort B — 6 Scholarship Offers',
    category: 'Admissions',
    requestedBy: 'P. Nair (Registrar)',
    department: 'Admissions',
    amount: 9600,
    impactSummary: 'Merit tuition waivers (25%) for Grade 9 entrants',
    beforeState: '6 applicants shortlisted on waitlist',
    afterState: 'Admitted with 25% merit discount active',
    riskLevel: 'Medium',
    submittedAt: '1d ago',
    status: 'Pending',
    requiresMfa: true,
  },
  {
    id: 'apr-105',
    title: 'Term 2 STEM Track Fee Structure Update',
    category: 'Fee Structure',
    requestedBy: 'M. Vance (Bursar)',
    department: 'Academic Fee Policy',
    amount: null,
    impactSummary: '+4.5% lab consumables levy for Grades 10–12',
    beforeState: 'Lab fee: GH₵180 / term',
    afterState: 'Lab fee: GH₵210 / term starting Term 2',
    riskLevel: 'High',
    submittedAt: '1d ago',
    status: 'Pending',
    requiresMfa: true,
  },
  {
    id: 'apr-106',
    title: 'Daily Tuition & Bursar Reconciliation Sign-Off',
    category: 'Reconciliation',
    requestedBy: 'M. Vance (Bursar)',
    department: 'School Bursary',
    amount: 14280,
    impactSummary: 'All 3 cashier desks + parent portal receipts matched',
    beforeState: 'Reconciliation Status: Pending Sign-off',
    afterState: 'Period locked & attested by Director',
    riskLevel: 'Routine',
    submittedAt: 'Today, 04:15 PM',
    status: 'Pending',
    requiresMfa: false,
  },
  {
    id: 'apr-107',
    title: 'Sibling Discount Exception — Patel Family',
    category: 'Discount',
    requestedBy: 'P. Nair (Registrar)',
    department: 'Student Billing',
    amount: 1120,
    impactSummary: '3rd child 15% fee discount application',
    beforeState: 'Standard fee: GH₵7,460',
    afterState: 'Discounted fee: GH₵6,340',
    riskLevel: 'Medium',
    submittedAt: '2d ago',
    status: 'Pending',
    requiresMfa: false,
  },
  {
    id: 'apr-108',
    title: 'Grade 11A Report Card Release Override',
    category: 'Result Override',
    requestedBy: 'Dr. H. Osei (Dean)',
    department: 'Academics',
    amount: null,
    impactSummary: 'Publish 11A results while 1 medical exemption pends',
    beforeState: 'Status: Ready for Release (Held)',
    afterState: 'Status: Published to Parent Portal',
    riskLevel: 'Medium',
    submittedAt: '2d ago',
    status: 'Pending',
    requiresMfa: true,
  },
];

export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'aud-1',
    who: 'C. Alvarez',
    role: 'Cashier',
    what: 'Applied manual 18% fee discount outside policy hours',
    category: 'Finance',
    when: 'Today, 07:42 AM',
    before: 'Fee Due: GH₵3,200.00',
    after: 'Fee Due: GH₵2,624.00 (Pending Review)',
    unusual: true,
    alertNote: 'Discount applied outside bursar window before 8:00 AM',
  },
  {
    id: 'aud-2',
    who: 'C. Mensah',
    role: 'Exams Officer',
    what: 'Modified Grade 10B Physics CA/Exam weighting after academic lock',
    category: 'Curriculum',
    when: 'Yesterday, 05:18 PM',
    before: 'Exam Weight: 70% / CA: 30%',
    after: 'Exam Weight: 60% / CA: 40% (Flagged)',
    unusual: true,
    alertNote: 'Assessment rubric modified after academic term lock window',
  },
  {
    id: 'aud-3',
    who: 'Dr. E. Mercer',
    role: 'Proprietor / Director',
    what: 'Approved October & November Utility Reconciliation',
    category: 'Approvals',
    when: 'Dec 14, 2026 · 04:10 PM',
    before: 'Reconciliation: Pending Director Sign-Off',
    after: 'Reconciliation: Signed & Locked',
    unusual: false,
  },
  {
    id: 'aud-4',
    who: 'Dr. H. Osei',
    role: 'Academic Dean',
    what: 'Published Term 1 Report Cards for Grade 12A & 12B',
    category: 'Academic',
    when: 'Dec 14, 2026 · 02:35 PM',
    before: 'Report Status: Ready for Release',
    after: 'Report Status: Published (118 families notified)',
    unusual: false,
  },
  {
    id: 'aud-5',
    who: 'R. Mensah',
    role: 'HR Officer',
    what: 'Flagged 2 expiring teaching contracts within 30 days',
    category: 'Staff',
    when: 'Dec 13, 2026 · 11:20 AM',
    before: 'Contract Status: Active',
    after: 'Contract Status: Renewal Review Due',
    unusual: false,
  },
  {
    id: 'aud-6',
    who: 'Dr. E. Mercer',
    role: 'Proprietor / Director',
    what: 'Exported Aged Arrears by Class CSV (Controlled)',
    category: 'Exports',
    when: 'Dec 12, 2026 · 09:50 AM',
    before: 'Export Log #418',
    after: 'CSV downloaded with MFA verification',
    unusual: false,
  },
];

export const INITIAL_CLASSES: ClassPerformance[] = [
  {
    id: 'cls-12a',
    className: 'Grade 12A — Sciences',
    gradeLead: 'Dr. H. Osei',
    students: 58,
    meanScore: 88.4,
    prevTermScore: 84.9,
    rank: 1,
    attendanceRate: 97.4,
    reportStatus: 'Published',
    missingSubjects: [],
    arrearsAmount: 4200,
  },
  {
    id: 'cls-11a',
    className: 'Grade 11A — STEM',
    gradeLead: 'L. Chen',
    students: 62,
    meanScore: 85.7,
    prevTermScore: 83.1,
    rank: 2,
    attendanceRate: 96.5,
    reportStatus: 'Ready for Release',
    missingSubjects: [],
    arrearsAmount: 6850,
  },
  {
    id: 'cls-10b',
    className: 'Grade 10B — General',
    gradeLead: 'K. Boateng',
    students: 64,
    meanScore: 79.2,
    prevTermScore: 80.6,
    rank: 5,
    attendanceRate: 94.1,
    reportStatus: 'Missing Marks',
    missingSubjects: ['Physics Lab', 'Further Math'],
    arrearsAmount: 14900,
  },
  {
    id: 'cls-9a',
    className: 'Grade 9A — Honors',
    gradeLead: 'A. Sharma',
    students: 66,
    meanScore: 84.1,
    prevTermScore: 81.4,
    rank: 3,
    attendanceRate: 96.0,
    reportStatus: 'Published',
    missingSubjects: [],
    arrearsAmount: 8100,
  },
  {
    id: 'cls-8a',
    className: 'Grade 8A — Middle',
    gradeLead: 'T. Brooks',
    students: 68,
    meanScore: 81.5,
    prevTermScore: 79.8,
    rank: 4,
    attendanceRate: 95.3,
    reportStatus: 'Missing Marks',
    missingSubjects: ['Mathematics'],
    arrearsAmount: 11400,
  },
  {
    id: 'cls-7b',
    className: 'Grade 7B — Foundation',
    gradeLead: 'N. Patel',
    students: 70,
    meanScore: 77.9,
    prevTermScore: 76.2,
    rank: 6,
    attendanceRate: 93.8,
    reportStatus: 'Missing Marks',
    missingSubjects: ['English Composition'],
    arrearsAmount: 21300,
  },
];

export const INITIAL_SUBJECTS: SubjectPerformance[] = [
  { subject: 'Mathematics', department: 'STEM', termAvg: 83.4, prevAvg: 80.2, passRate: 94 },
  { subject: 'English Language', department: 'Humanities', termAvg: 85.1, prevAvg: 84.5, passRate: 97 },
  { subject: 'Physics & Chemistry', department: 'Sciences', termAvg: 81.8, prevAvg: 79.1, passRate: 91 },
  { subject: 'Computer Science', department: 'STEM', termAvg: 89.2, prevAvg: 86.0, passRate: 98 },
  { subject: 'History & Civics', department: 'Humanities', termAvg: 82.6, prevAvg: 83.1, passRate: 95 },
];

export const INITIAL_EXPENSES: ExpenseEntry[] = [
  {
    id: 'exp-1',
    title: 'Monthly Faculty & Academic Staff Payroll',
    vendor: 'Internal School Payroll Clearing',
    category: 'Staff Payroll',
    amount: 86400,
    date: 'Dec 15, 2026',
    status: 'Pending Approval',
  },
  {
    id: 'exp-2',
    title: 'Campus Solar Microgrid & Classroom Power',
    vendor: 'Accra Campus Utilities Grid',
    category: 'Utilities & Power',
    amount: 11450,
    date: 'Dec 12, 2026',
    status: 'Settled',
  },
  {
    id: 'exp-3',
    title: 'Science & Robotics Lab Refit (PO #884)',
    vendor: 'EduLab Scientific Supplies',
    category: 'STEM & Labs',
    amount: 14800,
    date: 'Dec 11, 2026',
    status: 'Pending Approval',
  },
  {
    id: 'exp-4',
    title: 'School Bus Fleet Fuel & Student Transport',
    vendor: 'Campus Fleet Services',
    category: 'Transport',
    amount: 6820,
    date: 'Dec 09, 2026',
    status: 'Settled',
  },
  {
    id: 'exp-5',
    title: 'Academic Library Subscriptions & Core Textbooks',
    vendor: 'Afram Educational Press',
    category: 'Academics',
    amount: 4950,
    date: 'Dec 06, 2026',
    status: 'Settled',
  },
];

export const INITIAL_BUDGET_LINES: BudgetLine[] = [
  { id: 'bl-1', category: 'Staff Payroll & Benefits', allocated: 120000, spent: 102400, color: '#FF6A1A' },
  { id: 'bl-2', category: 'Campus Facilities & Utilities', allocated: 45000, spent: 36800, color: '#1F1F1F' },
  { id: 'bl-3', category: 'STEM Labs & Curriculum', allocated: 35000, spent: 28400, color: '#3A8D6B' },
  { id: 'bl-4', category: 'Transport & Fleet', allocated: 22000, spent: 16200, color: '#F59E0B' },
  { id: 'bl-5', category: 'Sports, Boarding & Welfare', allocated: 18000, spent: 10400, color: '#6366F1' },
];

export const DEPARTMENT_BUDGET_BY_TIMEFRAME: Record<
  TimeframeOption,
  DepartmentBudgetStat[]
> = {
  'This Term': [
    {
      department: 'Science',
      budget: 78000,
      actual: 68400,
      lead: 'Dr. H. Osei',
      note: 'Lab apparatus, reagents & robotics consumables',
    },
    {
      department: 'Arts',
      budget: 52000,
      actual: 41800,
      lead: 'A. Sharma',
      note: 'Humanities texts, studio & music recitals',
    },
    {
      department: 'Athletics',
      budget: 34000,
      actual: 24500,
      lead: 'K. Mensah',
      note: 'Inter-school meets, coaching & pitch upkeep',
    },
    {
      department: 'Administration',
      budget: 76000,
      actual: 59500,
      lead: 'M. Vance',
      note: 'Campus utilities, security, ICT & bursary ops',
    },
  ],
  'Last Month': [
    {
      department: 'Science',
      budget: 26000,
      actual: 23100,
      lead: 'Dr. H. Osei',
      note: 'Senior practical exam prep & glassware',
    },
    {
      department: 'Arts',
      budget: 17500,
      actual: 14900,
      lead: 'A. Sharma',
      note: 'Drama showcase staging & library periodicals',
    },
    {
      department: 'Athletics',
      budget: 10500,
      actual: 11100,
      lead: 'K. Mensah',
      note: 'Regional finals travel (+GH₵600 over cap)',
    },
    {
      department: 'Administration',
      budget: 26000,
      actual: 19300,
      lead: 'M. Vance',
      note: 'Solar grid service & office operations',
    },
  ],
  'This Week': [
    {
      department: 'Science',
      budget: 6500,
      actual: 5450,
      lead: 'Dr. H. Osei',
      note: 'WASSCE mock lab kits & sensor modules',
    },
    {
      department: 'Arts',
      budget: 4400,
      actual: 3400,
      lead: 'A. Sharma',
      note: 'Fine arts materials & debate travel',
    },
    {
      department: 'Athletics',
      budget: 2800,
      actual: 2150,
      lead: 'K. Mensah',
      note: 'Track maintenance & physio supplies',
    },
    {
      department: 'Administration',
      budget: 6300,
      actual: 5250,
      lead: 'M. Vance',
      note: 'Weekly campus logistics & parent notices',
    },
  ],
  'Academic Year': [
    {
      department: 'Science',
      budget: 234000,
      actual: 201200,
      lead: 'Dr. H. Osei',
      note: 'Annual STEM lab upgrades & Olympiad grants',
    },
    {
      department: 'Arts',
      budget: 156000,
      actual: 124800,
      lead: 'A. Sharma',
      note: 'Annual humanities curriculum & arts center',
    },
    {
      department: 'Athletics',
      budget: 102000,
      actual: 74100,
      lead: 'K. Mensah',
      note: 'Annual sports leagues & equipment replacement',
    },
    {
      department: 'Administration',
      budget: 228000,
      actual: 184500,
      lead: 'M. Vance',
      note: 'Annual campus utilities, fleet & licensing',
    },
  ],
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

export const DAILY_COLLECTION_TRENDS: DailyCollectionTrend[] = [
  {
    day: 'Mon',
    dateLabel: 'Dec 07',
    collected: 11200,
    target: 12000,
    receipts: 28,
    topChannel: 'Bank Transfer (61%)',
  },
  {
    day: 'Tue',
    dateLabel: 'Dec 08',
    collected: 15800,
    target: 13500,
    receipts: 39,
    topChannel: 'Parent Portal Card (48%)',
  },
  {
    day: 'Wed',
    dateLabel: 'Dec 09',
    collected: 9450,
    target: 12000,
    receipts: 22,
    topChannel: 'Mobile Money (42%)',
  },
  {
    day: 'Thu',
    dateLabel: 'Dec 10',
    collected: 18210,
    target: 14000,
    receipts: 44,
    topChannel: 'Bank Transfer (57%)',
  },
  {
    day: 'Fri',
    dateLabel: 'Dec 11',
    collected: 14280,
    target: 13500,
    receipts: 34,
    topChannel: 'Parent Portal Card (51%)',
  },
  {
    day: 'Mon',
    dateLabel: 'Dec 14',
    collected: 16450,
    target: 14000,
    receipts: 41,
    topChannel: 'Bank Transfer (59%)',
  },
  {
    day: 'Tue',
    dateLabel: 'Dec 15',
    collected: 14920,
    target: 14000,
    receipts: 36,
    topChannel: 'Mobile Money (44%)',
  },
];

export const ATTENDANCE_OUTLIERS: AttendanceOutlier[] = [
  {
    id: 'out-1',
    groupName: 'Grade 7B — Foundation',
    groupType: 'Student Cohort',
    lead: 'N. Patel',
    attendanceRate: 88.6,
    benchmarkRate: 95.0,
    flaggedCount: 8,
    severity: 'High',
    primaryCause: 'Morning bus Route C delays + 3 flu absences',
  },
  {
    id: 'out-2',
    groupName: 'Grade 10B — General',
    groupType: 'Student Cohort',
    lead: 'K. Boateng',
    attendanceRate: 90.4,
    benchmarkRate: 95.0,
    flaggedCount: 6,
    severity: 'High',
    primaryCause: 'Consecutive post-mock exam absences',
  },
  {
    id: 'out-3',
    groupName: 'STEM & Robotics Dept',
    groupType: 'Faculty Dept',
    lead: 'Dr. H. Osei',
    attendanceRate: 91.2,
    benchmarkRate: 96.0,
    flaggedCount: 2,
    severity: 'Moderate',
    primaryCause: '1 approved medical leave + 1 external Olympiad duty',
  },
  {
    id: 'out-4',
    groupName: 'Grade 8A — Middle',
    groupType: 'Student Cohort',
    lead: 'T. Brooks',
    attendanceRate: 92.8,
    benchmarkRate: 95.0,
    flaggedCount: 5,
    severity: 'Moderate',
    primaryCause: 'Late arrival cluster during first period',
  },
];

export const INITIAL_CASHIER_SESSIONS: CashierSession[] = [
  {
    id: 'cs-1',
    cashier: 'C. Alvarez',
    desk: 'Main Bursar Desk 1',
    shiftDate: 'Today, 08:00 – 16:00',
    collectedCash: 2450,
    collectedDigital: 11830,
    variance: 0,
    status: 'Balanced',
  },
  {
    id: 'cs-2',
    cashier: 'J. Mensah',
    desk: 'Annex Admissions Desk',
    shiftDate: 'Yesterday',
    collectedCash: 1920,
    collectedDigital: 8640,
    variance: -45,
    status: 'Variance Flagged',
  },
];

export const INITIAL_STAFF: StaffMemberOverview[] = [
  {
    id: 'st-1',
    name: 'Dr. H. Osei',
    department: 'Academics',
    role: 'Academic Dean',
    attendanceToday: 'Present',
    appraisalStatus: 'Completed',
    contractExpiry: 'Aug 2028',
    expiringSoon: false,
    monthlyPayroll: 6200,
  },
  {
    id: 'st-2',
    name: 'M. Vance',
    department: 'Finance',
    role: 'School Bursar',
    attendanceToday: 'Present',
    appraisalStatus: 'Completed',
    contractExpiry: 'Dec 2027',
    expiringSoon: false,
    monthlyPayroll: 5400,
  },
  {
    id: 'st-3',
    name: 'K. Boateng',
    department: 'Sciences',
    role: 'Senior Physics Lead',
    attendanceToday: 'Present',
    appraisalStatus: 'In Review',
    contractExpiry: 'Jan 14, 2027',
    expiringSoon: true,
    monthlyPayroll: 4100,
  },
  {
    id: 'st-4',
    name: 'L. Chen',
    department: 'STEM',
    role: 'Robotics Coordinator',
    attendanceToday: 'On Leave',
    appraisalStatus: 'Completed',
    contractExpiry: 'Jun 2028',
    expiringSoon: false,
    monthlyPayroll: 4300,
  },
  {
    id: 'st-5',
    name: 'T. Brooks',
    department: 'Mathematics',
    role: 'Middle School Teacher',
    attendanceToday: 'Present',
    appraisalStatus: 'Overdue',
    contractExpiry: 'Jan 28, 2027',
    expiringSoon: true,
    monthlyPayroll: 3650,
  },
];

export const INITIAL_LEAVE_REQUESTS: LeaveRequestItem[] = [
  {
    id: 'lv-1',
    staffName: 'L. Chen',
    department: 'STEM',
    dates: 'Dec 16 – Dec 18',
    reason: 'Annual family medical leave',
    status: 'Approved',
  },
  {
    id: 'lv-2',
    staffName: 'A. Sharma',
    department: 'Humanities',
    dates: 'Dec 21 – Dec 23',
    reason: 'National curriculum examination panel',
    status: 'Pending',
  },
];

export const INITIAL_ACADEMIC_PROGRAMS: AcademicProgramOverview[] = [
  {
    id: 'prog-1',
    divisionName: 'Senior High STEM & Lab Sciences',
    code: 'SCI-12',
    departmentHead: 'Dr. H. Osei',
    category: 'STEM & Labs',
    syllabusCoveragePct: 96,
    moderationTargetPct: 90,
    passBenchmarkPct: 95,
    grantAllocation: 22000,
    moderationStatus: 'Verified',
    flaggedGap: 'Lab practicals verified',
  },
  {
    id: 'prog-2',
    divisionName: 'WASSCE & Grade 12 Exam Cohort',
    code: 'EXM-12',
    departmentHead: 'P. Nair',
    category: 'Exam Cohort',
    syllabusCoveragePct: 92,
    moderationTargetPct: 95,
    passBenchmarkPct: 98,
    grantAllocation: 18500,
    moderationStatus: 'Pending Sign-Off',
    flaggedGap: 'Mock exam moderation pack awaiting review',
  },
  {
    id: 'prog-3',
    divisionName: 'Junior High Humanities & Languages',
    code: 'HUM-09',
    departmentHead: 'A. Sharma',
    category: 'Humanities',
    syllabusCoveragePct: 86,
    moderationTargetPct: 90,
    passBenchmarkPct: 91,
    grantAllocation: 9400,
    moderationStatus: 'Follow-Up Due',
    flaggedGap: '2 literature coursework scripts pending',
  },
  {
    id: 'prog-4',
    divisionName: 'Middle School Computing & Math',
    code: 'MTH-08',
    departmentHead: 'T. Brooks',
    category: 'Computing & Math',
    syllabusCoveragePct: 95,
    moderationTargetPct: 90,
    passBenchmarkPct: 93,
    grantAllocation: 12600,
    moderationStatus: 'Verified',
    flaggedGap: 'Term pacing on target',
  },
];

export const INITIAL_NOTICES: SchoolNotice[] = [
  {
    id: 'not-1',
    audience: 'All Parents',
    subject: 'Term 1 Report Card Release & Term Break Dates',
    body: 'Report cards for Grades 9 & 12 are now available on the Parent Portal. Term 1 closes Friday Dec 19 at 1:00 PM.',
    sentBy: 'Dr. E. Mercer',
    sentAt: 'Yesterday, 03:30 PM',
    recipientsCount: 1140,
  },
  {
    id: 'not-2',
    audience: 'All Staff',
    subject: 'Final Mark Entry Deadline & Payroll Cutoff',
    body: 'Please submit all pending Physics and Grade 8 Math marks by Thursday 5:00 PM. December payroll clears Dec 20.',
    sentBy: 'Dr. E. Mercer',
    sentAt: 'Dec 13, 2026 · 09:00 AM',
    recipientsCount: 94,
  },
];

export const INITIAL_REPORTS: ReadyReport[] = [
  {
    id: 'rep-1',
    key: 'results_summary',
    title: 'Term 1 Academic Results Summary',
    category: 'Results',
    description: 'Class rankings, subject pass rates, term-on-term deltas, and pending marks.',
    lastGenerated: 'Today, 04:00 AM',
    sensitive: true,
    scheduleFrequency: 'End of Term',
    scheduledRecipient: 'director@steadischool.edu.gh',
  },
  {
    id: 'rep-2',
    key: 'fees_summary',
    title: 'Fees Billed vs Collected Summary',
    category: 'Fees',
    description: 'Daily, weekly, and term tuition receipts with payment method breakdown.',
    lastGenerated: 'Today, 04:00 AM',
    sensitive: true,
    scheduleFrequency: 'Weekly',
    scheduledRecipient: 'director@steadischool.edu.gh',
  },
  {
    id: 'rep-3',
    key: 'aged_arrears',
    title: 'Aged Fee Arrears by Class',
    category: 'Aged Arrears',
    description: '30/60/90+ day overdue tuition balances by grade and family account.',
    lastGenerated: 'Yesterday',
    sensitive: true,
    scheduleFrequency: 'Weekly',
    scheduledRecipient: 'director@steadischool.edu.gh',
  },
  {
    id: 'rep-4',
    key: 'attendance_digest',
    title: 'Whole-School Attendance Digest',
    category: 'Attendance',
    description: 'Student and faculty attendance patterns, late arrivals, and approved leave.',
    lastGenerated: 'Today, 09:00 AM',
    sensitive: false,
    scheduleFrequency: 'None',
    scheduledRecipient: 'director@steadischool.edu.gh',
  },
  {
    id: 'rep-5',
    key: 'staff_payroll',
    title: 'Staff Payroll & Contract Compliance',
    category: 'Staff',
    description: 'Monthly payroll totals, appraisal completion, and expiring staff contracts.',
    lastGenerated: 'Dec 14, 2026',
    sensitive: true,
    scheduleFrequency: 'Monthly',
    scheduledRecipient: 'director@steadischool.edu.gh',
  },
  {
    id: 'rep-6',
    key: 'curriculum_pacing',
    title: 'Curriculum Pacing & Exam Moderation',
    category: 'Curriculum',
    description: 'Department syllabus completion, internal moderation sign-offs, and academic grant allocation.',
    lastGenerated: 'Dec 13, 2026',
    sensitive: false,
    scheduleFrequency: 'Monthly',
    scheduledRecipient: 'director@steadischool.edu.gh',
  },
];

export const INITIAL_EXPORT_LOGS: ExportLogRecord[] = [
  {
    id: 'ex-1',
    reportTitle: 'Aged Fee Arrears by Class',
    exportedBy: 'Dr. E. Mercer',
    exportedAt: 'Dec 12, 2026 · 09:50 AM',
    format: 'CSV',
    sensitive: true,
  },
];

export const SCHOOL_ROLES: SchoolRoleDefinition[] = [
  {
    id: 'role-owner',
    roleName: 'Proprietor / Owner (You)',
    holders: ['Dr. Elena Mercer'],
    holderCount: 1,
    scope: 'Whole School Oversight',
    permissions: [
      'View all Academic, Finance, Faculty & Governance dashboards',
      'Approve admissions, discounts, refunds, expenses & payroll',
      'Sign off reconciliations, exam moderation & result overrides',
      'Send all-parent / all-staff notices & export controlled reports',
    ],
    restrictions: 'Cannot enter marks, record payments, edit students, or change system config',
  },
  {
    id: 'role-dean',
    roleName: 'Principal / Academic Dean',
    holders: ['Dr. H. Osei', 'P. Nair'],
    holderCount: 2,
    scope: 'Academics & Admissions',
    permissions: [
      'Review & verify class mark sheets and report card readiness',
      'Recommend admissions cohorts & merit scholarships',
      'Monitor teacher attendance and student discipline logs',
    ],
    restrictions: 'Cannot approve high-value refunds, payroll, or fee changes',
  },
  {
    id: 'role-bursar',
    roleName: 'School Bursar & Cashiers',
    holders: ['M. Vance', 'C. Alvarez', 'J. Mensah'],
    holderCount: 3,
    scope: 'Billing & Collections',
    permissions: [
      'Record tuition receipts and open/close daily cashier shifts',
      'Prepare payroll batches and vendor purchase requests',
      'Submit daily bank reconciliations for Director sign-off',
    ],
    restrictions: 'Cannot self-approve refunds > GH₵500, payroll runs, or fee policy edits',
  },
  {
    id: 'role-sysadmin',
    roleName: 'System Administrator',
    holders: ['D. Kowalski'],
    holderCount: 1,
    scope: 'Configuration & RBAC',
    permissions: [
      'Maintain academic calendar, grading scheme, and fee policy rules',
      'Provision staff accounts and assign permission roles upon request',
    ],
    restrictions: 'Cannot sign off financial reconciliations or approve payroll',
  },
];

export const INITIAL_SCHOOL_SETTINGS: SchoolSettingsSnapshot = {
  schoolName: 'Steadi International Academy',
  motto: 'Rigour, Integrity & Scholarship',
  academicYear: '2026 / 2027',
  currentTerm: 'Term 1 (First Term)',
  termDates: 'Sep 07, 2026 – Dec 19, 2026',
  nextHoliday: 'Christmas & Term Break · Dec 20 – Jan 06',
  gradingScheme: [
    { grade: 'A / Distinction', range: '80% – 100%', remark: 'Honors Standing' },
    { grade: 'B / Merit', range: '70% – 79%', remark: 'Proficient' },
    { grade: 'C / Credit', range: '60% – 69%', remark: 'Satisfactory' },
    { grade: 'D / Pass', range: '50% – 59%', remark: 'Needs Support' },
    { grade: 'F / Below', range: '0% – 49%', remark: 'Academic Intervention' },
  ],
  feePolicy: {
    gracePeriodDays: 14,
    latePenaltyPct: 2.5,
    siblingDiscountPct: 15,
    bursarDailyCashLimit: 3000,
  },
  branding: {
    primaryColor: '#171717',
    accentColor: '#FF6A1A',
    crestLabel: 'Steadi Academy Crest (Active on Parent Portal & Report Cards)',
  },
};

export const INITIAL_DIRECTOR_PROFILE: DirectorProfile = {
  fullName: 'Dr. Elena Mercer',
  roleTitle: 'Proprietor & School Director',
  email: 'director@steadischool.edu.gh',
  phone: '+233 30 274 8312',
  campus: 'Main Campus & Science Annex · East Legon, Accra',
  schoolName: 'Steadi International Academy',
  registrationId: 'GES-AC-94381',
  mfaMethod: 'Hardware Passkey + TOTP Authenticator',
  mfaLastVerified: 'Verified at sign-in (MFA Required)',
};

export const INITIAL_SESSIONS: ActiveSession[] = [
  {
    id: 's1',
    device: 'Chrome 131 · macOS Sequoia (MFA Verified)',
    location: 'Proprietor Office · East Legon Campus',
    lastSeen: 'Active now',
    current: true,
  },
  {
    id: 's2',
    device: 'Steadi Executive iOS · iPad Pro',
    location: 'Accra, GH',
    lastSeen: '2 hours ago',
    current: false,
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'n1',
    title: 'December Faculty Payroll Ready for Final Sign-Off',
    detail: 'GH₵86,400.00 batch verified by HR & Bursar. Requires MFA approval.',
    time: '18m ago',
    unread: true,
    category: 'Approvals',
  },
  {
    id: 'n2',
    title: 'Unusual Activity Alert: Off-Hours Discount',
    detail: '18% discount applied at 07:42 AM before bursar opening window.',
    time: '1h ago',
    unread: true,
    category: 'Security',
  },
  {
    id: 'n3',
    title: '3 Classes Still Missing Final Term Marks',
    detail: 'Grade 10B, 8A, and 7B have pending subject submissions.',
    time: '3h ago',
    unread: true,
    category: 'Academic',
  },
  {
    id: 'n4',
    title: 'Grade 12 Exam Moderation Awaiting Sign-Off',
    detail: 'WASSCE & Grade 12 Exam Cohort internal moderation pack is ready for Director review.',
    time: '1d ago',
    unread: false,
    category: 'Academic',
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

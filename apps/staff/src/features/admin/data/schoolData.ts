export type SchoolNavTab =
  | 'Home'
  | 'Students'
  | 'Guardians'
  | 'Structure'
  | 'Attendance'
  | 'Users'
  | 'Comms'
  | 'Reports'
  | 'Settings'
  | 'Oversight';

export type StudentStatus = 'Active' | 'Suspended' | 'Withdrawn' | 'Graduated';

export interface StudentGuardianLink {
  guardianId: string;
  name: string;
  relationship: string;
  phone: string;
  verified: boolean;
  mayCollect: boolean;
  receivesAlerts: boolean;
  primaryContact: boolean;
}

export interface StudentDocument {
  id: string;
  title: string;
  type: 'Birth Record' | 'Previous Report' | 'Medical Form' | 'Transfer Letter';
  uploadedAt: string;
  expiryDate?: string | undefined;
  visibility: 'Admin Only' | 'Teachers & Admin' | 'Parents & Staff';
  storagePath?: string | undefined;
  file?: File | undefined;
}

export interface StudentNote {
  id: string;
  author: string;
  date: string;
  visibility: 'Admin Only' | 'Class Teacher & Admin' | 'All Staff';
  content: string;
}

export interface StudentHistoryEntry {
  id: string;
  date: string;
  actor: string;
  action: string;
  detail: string;
}

export interface StudentRecord {
  id: string;
  admissionNo: string;
  firstName: string;
  lastName: string;
  preferredName?: string | undefined;
  house?: string | undefined;
  nationality?: string | undefined;
  intakeYear?: string | undefined;
  gender: 'Female' | 'Male';
  dob: string;
  classId: string;
  className: string;
  stream: string;
  status: StudentStatus;
  admissionDate: string;
  address: string;
  previousSchool: string;
  newIntake: boolean;
  feeCleared: boolean;
  feeBilled: number;
  feePaid: number;
  attendanceRate: number;
  presentDays: number;
  lateDays: number;
  absentDays: number;
  termAverage: number;
  classPosition: string;
  photoUrl?: string | undefined;
  guardians: StudentGuardianLink[];
  documents: StudentDocument[];
  notes: StudentNote[];
  history: StudentHistoryEntry[];
}

export interface GuardianRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  appStatus: 'Active' | 'Invited' | 'Not Set Up' | 'Blocked';
  childrenNames: string[];
  contactIssue?: string | undefined;
}

export interface LinkVerificationItem {
  id: string;
  guardianName: string;
  guardianPhone: string;
  requestedStudent: string;
  admissionNo: string;
  relationship: string;
  submittedDate: string;
  suppliedDob: string;
  actualDob: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reason?: string | undefined;
}

export interface CollectorAuthorization {
  id: string;
  studentName: string;
  collectorName: string;
  relationship: string;
  phone: string;
  validFrom: string;
  validTo: string;
  photoInitials: string;
  active: boolean;
}

export interface SchoolClass {
  id: string;
  name: string;
  level: string;
  stream: string;
  capacity: number;
  enrolled: number;
  classTeacher: string;
  room: string;
  registerMarkedToday: boolean;
  archived?: boolean;
}

export interface AcademicYearItem {
  id: string;
  year: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  locked: boolean;
}

export interface AcademicTerm {
  id: string;
  year: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  locked: boolean;
}

export interface SubjectAssignment {
  id: string;
  code: string;
  name: string;
  type: 'Core' | 'Elective';
  className: string;
  teacher: string;
  weighting: number;
}

export interface AssessmentTypeItem {
  id: string;
  name: string;
  maxScore: number;
  weight: number;
  dueDate: string;
}

export interface GradingBand {
  id: string;
  from: number;
  to: number;
  grade: string;
  remark: string;
  points: number;
}

export interface RemarkTemplate {
  id: string;
  bandLabel: string;
  minScore: number;
  maxScore: number;
  classTeacherTemplate: string;
  headteacherTemplate: string;
}

export interface MarksSubmission {
  id: string;
  className: string;
  subject: string;
  teacher: string;
  enteredBy: string;
  reviewedBy?: string | undefined;
  status:
    | 'Not Started'
    | 'Draft'
    | 'Submitted'
    | 'Reviewed'
    | 'Approved'
    | 'Published'
    | 'Late'
    | 'Returned';
  submittedAge: string;
  studentsScored: number;
  totalStudents: number;
  missingCount?: number;
  absentExemptStudents?: { studentName: string; state: 'Absent' | 'Exempt' }[];
  averageScore: number;
  lastTermAvg: number;
  outliers: string[];
  scores: { studentName: string; classWork: number; test: number; exam: number; total: number }[];
  reopenReason?: string | undefined;
}

export interface MarkCorrectionRequest {
  id: string;
  studentName: string;
  className: string;
  subject: string;
  teacher: string;
  assessment: string;
  beforeScore: number;
  afterScore: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
}

export interface AttendanceRegisterRow {
  id: string;
  className: string;
  teacher: string;
  present: number;
  late: number;
  absent: number;
  markedAt: string;
  status: 'Marked' | 'Pending';
  verified?: boolean;
}

export interface AttendanceCorrectionItem {
  id: string;
  studentName: string;
  className: string;
  date: string;
  fromState: 'Absent' | 'Late';
  toState: 'Present' | 'Late';
  requestedBy: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
}

export interface TermClosingItem {
  id: string;
  label: string;
  required: boolean;
  status: 'Done' | 'Not Done' | 'Waived';
  detail: string;
  waiveReason?: string | undefined;
}

export interface StaffMember {
  id: string;
  name: string;
  department: string;
  title: string;
  email: string;
  phone: string;
  status: 'On Duty' | 'Absent Today' | 'On Leave';
  classes: string[];
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: string;
  scope: string;
  status: 'Active' | 'Invited' | 'Deactivated';
  lastSignIn: string;
  mfaEnabled: boolean;
  coverDates?: string | undefined;
}

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  userCount: number;
  isSystemAdmin?: boolean;
  permissions: {
    key: string;
    label: string;
    enabled: boolean;
    requiresOwnerApproval?: boolean;
    adminHolds: boolean;
  }[];
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  user: string;
  module: 'Students' | 'Guardians' | 'Academics' | 'Marks' | 'Users & Roles' | 'Settings' | 'Comms';
  action: string;
  detail: string;
  device?: string | undefined;
  sensitive?: boolean;
}

export interface AbsenceFollowUpItem {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  consecutiveDays: number;
  pattern: string;
  followedUp: boolean;
  lastContacted?: string | undefined;
}

export interface RoleChangeRequest {
  id: string;
  userName: string;
  requestedRole: string;
  reason: string;
  requestedBy: string;
  sensitive: boolean;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Sent to Owner';
  age: string;
}

export interface ActiveUserSession {
  id: string;
  userId: string;
  device: string;
  location: string;
  ip: string;
  time: string;
  current: boolean;
}

export interface PaymentReceiptViewItem {
  id: string;
  receiptNo: string;
  studentName: string;
  className: string;
  amount: number;
  method: 'Mobile Money' | 'Bank Transfer' | 'Cashier Office';
  date: string;
  status: 'Confirmed' | 'Pending';
}

export interface ApprovalThresholdItem {
  id: string;
  label: string;
  currentValue: string;
  ownerOnly: boolean;
  pendingRequest?: string | undefined;
}

export interface FeeStructureItem {
  id: string;
  classLevel: string;
  tuition: number;
  development: number;
  examFee: number;
  total: number;
  discountRule: string;
}

export interface FeeChangeRequest {
  id: string;
  title: string;
  requestedBy: string;
  date: string;
  status: 'Sent to Accountant' | 'Under Review' | 'Implemented';
  note: string;
}

export interface NoticeItem {
  id: string;
  title: string;
  audience: string;
  channel: 'In-App & SMS' | 'In-App' | 'SMS';
  status: 'Sent' | 'Scheduled' | 'Draft';
  timestamp: string;
  deliveredCount?: number | undefined;
  failedCount?: number | undefined;
  readCount?: number | undefined;
  body: string;
  attachmentName?: string | undefined;
}

export interface MessageInboxItem {
  id: string;
  sender: string;
  senderRole: 'Parent' | 'Staff';
  subject: string;
  preview: string;
  assignedTo: string;
  status: 'Open' | 'Answered' | 'Closed';
  time: string;
  internalNote?: string | undefined;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string;
  category: 'Holiday' | 'Academic' | 'Meeting' | 'Exam';
  audience: 'All School' | 'Staff Only' | 'Parents & Staff';
}

export interface SchoolSettingsState {
  schoolName: string;
  motto: string;
  phone: string;
  email: string;
  address: string;
  language: 'English (UK)' | 'English (US)' | 'French';
  logoUploadedName: string;
  stampUploadedName: string;
  signatureUploadedName: string;
  admissionFormat: string;
  nextAdmissionSeq: number;
  roundingRule: 'Truncated to 2 decimals' | 'Nearest Whole' | '1 Decimal Place';
  positionRule: 'Standard Competition (1,2,2,4)' | 'Dense Ranking (1,1,2)' | 'Hidden from Parents';
  passMarkPercent: number;
  registerMode: 'Daily Register' | 'Per-Period Register';
  lateCutoff: string;
  correctionWindowMins: number;
  absenceReasons: string[];
  quietHours: string;
  smsSenderName: string;
  smsTriggerAttendance: boolean;
  smsTriggerFeeReminder: boolean;
  smsTriggerReportPublished: boolean;
  smsMonthlyLimit: number;
  smsUsedThisMonth: number;
  bulkSmsSecondApprovalThreshold: number;
  whoMaySendBulk: 'Headteacher & Front Office' | 'Headteacher Only';
  linkRequestRule: 'Strict DOB + Phone Match & Manual Approval' | 'Admin Verification Required';
  parentSeesPositions: boolean;
  parentSeesBalances: boolean;
  parentSeesAttendance: boolean;
  parentSeesRemarks: boolean;
  holdReportCardsForFees: boolean;
  mfaRequiredRoles: string[];
  sessionTimeoutMins: number;
  passwordMinLength: number;
  requireSpecialChar: boolean;
  signInAlertEmails: string;
  showVerificationCodeOnDocs: boolean;
  docFooterText: string;
  receiptTemplateHeader: string;
  letterTemplateFooter: string;
  retentionYears: number;
  integrations?: IntegrationStatus[];
}

export interface IntegrationStatus {
  key: string;
  name: string;
  provider: string;
  status: string;
  lastTest: string;
}

export interface DataActivityRecord {
  id: string;
  type: 'Import' | 'Export';
  title: string;
  actor: string;
  timestamp: string;
  rowCount: number;
  status: 'Completed' | 'Undone';
}

export interface StudentAcademicsSubject {
  subjectName: string;
  averagePct: number;
  assessmentCount: number;
  grade: string | null;
  remark: string | null;
  assessments: { name: string; scoreText: string; maxText: string; pct: number }[];
}

export interface StudentAcademicsTerm {
  id: string;
  name: string;
  startsOn: string;
  locked: boolean;
  averagePct: number;
  reportStatus: string;
  subjects: StudentAcademicsSubject[];
}

export interface StudentAttendanceDay {
  date: string;
  dow: string;
  status: 'present' | 'absent' | 'late' | 'excused' | '';
}

export interface AttendanceTrendPoint {
  label: string;
  fullName: string;
  attendancePct: number;
  marksPct: number;
}

export interface StatusRequestItem {
  id: string;
  studentId: string;
  studentName: string;
  admissionNo: string;
  requestedStatus: string;
  effectiveDate: string;
  reason: string;
  status: string;
  decisionNote?: string | null;
  createdAt: string;
}

export interface PromotionBatchRecord {
  id: string;
  title: string;
  sourceClassId: string;
  sourceClassName: string | null;
  status: string;
  createdAt: string;
  items: {
    id: string;
    studentId: string;
    studentName: string;
    admissionNo: string;
    proposedClassId: string | null;
    disposition: string;
    note: string | null;
  }[];
}

export interface RecordCorrectionItem {
  id: string;
  studentId: string;
  studentName: string;
  requestedByLabel: string;
  fieldName: string;
  oldValue: string | null;
  newValue: string;
  reason: string;
  documentPath: string | null;
  status: string;
  createdAt: string;
}

export interface HouseGroupItem {
  id: string;
  kind: string;
  name: string;
  patronName: string | null;
  description: string | null;
  memberCount: number;
}

export interface GeneratedLetterItem {
  id: string;
  studentId: string;
  studentName: string;
  letterType: string;
  referenceNo: string;
  recipientName: string | null;
  bodyPreview: string;
  createdAt: string;
}

export interface AccessReviewItem {
  id: string;
  reviewerName: string;
  usersReviewed: number;
  issuesFlagged: number;
  checklist: Record<string, unknown>;
  summary: string;
  createdAt: string;
}

export interface SupportRequestItem {
  id: string;
  pagePath: string;
  subject: string;
  details: string;
  status: string;
  createdAt: string;
}

export function formatCurrency(value: number, options?: { decimals?: number }): string {
  const decimals = options?.decimals ?? 0;
  return `GH₵${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function truncateTwoDecimals(value: number): string {
  if (!Number.isFinite(value)) return '0.00';
  const truncated = Math.trunc(value * 100) / 100;
  return truncated.toFixed(2);
}

export function isValidGhanaPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s()-]/g, '');
  return /^(\+233|233|0)(2|3|5)\d{8}$/.test(cleaned);
}

export function computeCompetitionPositions<T extends { id: string; score: number }>(
  items: T[],
): Record<string, string> {
  const sorted = [...items].sort((a, b) => b.score - a.score);
  const result: Record<string, string> = {};
  let currentRank = 1;
  sorted.forEach((item, idx) => {
    if (idx > 0 && (sorted[idx - 1]?.score ?? 0) > item.score) {
      currentRank = idx + 1;
    }
    const suffix =
      currentRank % 10 === 1 && currentRank % 100 !== 11
        ? 'st'
        : currentRank % 10 === 2 && currentRank % 100 !== 12
          ? 'nd'
          : currentRank % 10 === 3 && currentRank % 100 !== 13
            ? 'rd'
            : 'th';
    result[item.id] = `${currentRank}${suffix} of ${sorted.length}`;
  });
  return result;
}

/** Human date label matching the reference UI format, e.g. "Dec 16, 2026". */
export function todayLabel(): string {
  return new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/** Today's date as YYYY-MM-DD in local time. */
export function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** ISO date `days` from today (local time). */
export function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
